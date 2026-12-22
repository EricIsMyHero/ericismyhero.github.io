//! Read-only simulation results, copied by the browser before the next call.
use std::cell::RefCell;
use std::ptr::null;

mod water;

const FX: [i64; 9] = [170, 165, 178, 172, 160, 181, 175, 168, 174];
const SHOCK: [i64; 8] = [0, 5, -8, 12, -6, 4, -10, 8];
const PRICES: [(i64, i64); 4] = [
    (41000, 33000),
    (67000, 49800),
    (16800, 43500),
    (53000, 119000),
];

thread_local! {
    static RESULT: RefCell<[i32;12]> = const {RefCell::new([0;12])};
}

fn publish(values: &[i64]) -> *const i32 {
    RESULT.with_borrow_mut(|out| {
        for (dest, &v) in out.iter_mut().zip(values) {
            *dest = v.try_into().expect("bounded trade result");
        }
        out.as_ptr()
    })
}

// Round to nearest qəpik. Negative demand ties follow JS Math.round (-1.5 -> -1).
fn round(n: i64, d: i64) -> i64 {
    (n + d / 2).div_euclid(d)
}

struct Trade {
    week: usize,
    product: usize,
    port: usize,
    units: i64,
}
impl Trade {
    fn new(week: usize, product: usize, port: usize, units: i32) -> Option<Self> {
        if !(1..=8).contains(&week)
            || product >= PRICES.len()
            || port > 1
            || !(1..=20).contains(&units)
        {
            return None;
        }
        Some(Self {
            week: week - 1,
            product,
            port,
            units: units.into(),
        })
    }
    fn ledger(&self) -> [i64; 12] {
        let Self {
            week: i,
            product: p,
            port,
            units: u,
        } = *self;
        let (base, sell) = PRICES[p];
        let price = round(base * (100 + SHOCK[(i + p * 2) % 8]), 100);
        let buy = round(price * u * if p < 2 { 100 } else { FX[i] }, 100);
        let freight = if port == 0 {
            12500 + u * 3200
        } else {
            19500 + u * 4300
        } + if i == 3 { u * 2100 } else { 0 };
        let tariff =
            if port == 0 { 8 } else { 4 } + if p == 3 { 3 } else { 0 } + if i == 5 { 3 } else { 0 };
        let duty = round((buy + freight) * tariff, 100);
        let cost = buy + freight + duty;
        let market = round(
            sell * (100 + SHOCK[(i + p + port) % 8] + port as i64 * 3),
            100,
        );
        let demand = 8 + ((i * 3 + p * 2 + port * 4) % 9) as i64;
        let forecast = round(market * if p < 2 { FX[i] } else { 100 }, 100);
        let break_even = (cost + u - 1) / u;
        let estimate =
            demand.min(u) * forecast + round(forecast * 55 * (u - demand).max(0), 100) - cost;
        [
            price, buy, freight, tariff, duty, cost, FX[i], market, demand, forecast, break_even,
            estimate,
        ]
    }
    fn settle(&self, rate: i64) -> [i64; 8] {
        let Self {
            week: i,
            product: p,
            port,
            units: u,
        } = *self;
        let [_, _, _, _, _, cost, _, market, expected, ..] = self.ledger();
        let change = SHOCK[(i + p * 3 + port + 1) % 8];
        let demand = (expected + round(change, 4) - rate / 2).max(1);
        let gross = market * (100 + change) * if p < 2 { FX[i + 1] } else { 100 };
        let price = round(gross * (100 + rate), 1_000_000);
        let sold = u.min(demand);
        let clearance = round(gross * 55 * (u - sold), 1_000_000);
        let revenue = sold * price + clearance;
        [
            change,
            demand,
            price,
            sold,
            clearance,
            revenue,
            revenue - cost,
            FX[i + 1],
        ]
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn quote(week: usize, product: usize, port: usize, units: i32) -> *const i32 {
    Trade::new(week, product, port, units).map_or(null(), |trade| publish(&trade.ledger()))
}

#[unsafe(no_mangle)]
pub extern "C" fn sale(
    week: usize,
    product: usize,
    port: usize,
    units: i32,
    rate: i32,
) -> *const i32 {
    if !matches!(rate, -10 | 0 | 10) {
        return null();
    }
    Trade::new(week, product, port, units)
        .map_or(null(), |trade| publish(&trade.settle(rate.into())))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn money_and_demand_ties() {
        assert_eq!(round(55, 10), 6);
        assert_eq!(round(-10, 4), -2);
    }
    #[test]
    fn ledger_balances() {
        for week in 1..=8 {
            for product in 0..4 {
                let trade = Trade::new(week, product, 1, 20).unwrap();
                let [_, buy, freight, _, duty, cost, ..] = trade.ledger();
                assert_eq!(cost, buy + freight + duty);
                for rate in [-10, 0, 10] {
                    let [_, _, price, sold, clearance, revenue, profit, _] = trade.settle(rate);
                    assert_eq!(sold * price + clearance, revenue);
                    assert_eq!(profit + cost, revenue);
                }
            }
        }
    }
}
