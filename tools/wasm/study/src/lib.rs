//! Synchronous numeric kernels. The host copies output before the next call.
//! No allocator or variable-length data crosses the WebAssembly boundary.
use std::cell::RefCell;

mod motion;
mod draft;

const CAPACITY: usize = 4096;
thread_local! {
    static BUFFER: RefCell<[f64; CAPACITY]> = const { RefCell::new([0.; CAPACITY]) };
}

#[unsafe(no_mangle)]
pub extern "C" fn buffer() -> *mut f64 {
    BUFFER.with_borrow_mut(|b| b.as_mut_ptr())
}

// Input: pairs of attempted credits and scores. Output: attempted, earned, target requirement.
#[unsafe(no_mangle)]
pub extern "C" fn gpa(count: usize, target: f64, left: f64) -> f64 {
    if count > CAPACITY / 2 {
        return f64::NAN;
    }
    BUFFER.with_borrow_mut(|b| {
        let (mut weighted, mut total, mut earned) = (0., 0., 0.);
        for pair in b[..count * 2].chunks_exact(2) {
            let (credit, score) = (pair[0], pair[1]);
            if !credit.is_finite() || credit <= 0. || !(0.0..=100.0).contains(&score) {
                continue;
            }
            total += credit;
            if score >= 51. {
                earned += credit;
                weighted += score * credit;
            }
        }
        b[..count * 2].fill(0.);
        b[0] = total;
        b[1] = earned;
        b[2] = if left > 0. {
            (target * (total + left) - weighted) / left
        } else {
            0.
        };
        if total > 0. { weighted / total } else { 0. }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn forest(n: f64, best: f64, types: f64) {
    let minutes = n * 25.;
    let trees = (minutes / 60.).floor();
    let areas = if best >= 30. {
        3.
    } else if best >= 7. {
        2.
    } else {
        1.
    };
    BUFFER.with_borrow_mut(|b| {
        b[..7].copy_from_slice(&[
            minutes,
            trees,
            n - trees,
            60. - minutes % 60.,
            areas,
            (1. + (minutes / 300.).floor()).min(types),
            (n / 24.).ceil().max(1.),
        ])
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn plot(first: f64, count: usize, types: f64) {
    BUFFER.with_borrow_mut(|b| {
        for (i, cell) in b[..count.min(24)].iter_mut().enumerate() {
            let serial = first + i as f64 + 1.;
            let available = (1. + (serial / 12.).floor()).min(types);
            *cell = if serial % 12. == 0. {
                available - 1.
            } else {
                (serial - 1.) % available
            };
        }
    })
}

// Input: attempts per subject. Output: zero if unlocked, otherwise remaining attempts.
#[unsafe(no_mangle)]
pub extern "C" fn atlas(count: usize, attempts: f64) -> usize {
    if count > CAPACITY {
        return 0;
    }
    BUFFER.with_borrow_mut(|b| {
        let opened = count.min((attempts + 1.) as usize);
        let mut slots = opened.saturating_sub(
            b[..count]
                .iter()
                .enumerate()
                .filter(|(i, n)| *i == 0 || **n > 0.)
                .count(),
        );
        let mut remaining = 0.;
        for (i, v) in b[..count].iter_mut().enumerate() {
            if i == 0 || *v > 0. {
                *v = 0.;
            } else if slots > 0 {
                slots -= 1;
            } else {
                remaining += 1.;
                *v = remaining;
            }
        }
        opened
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn failed_credit_counts_only_in_denominator() {
        BUFFER.with_borrow_mut(|b| b[..4].copy_from_slice(&[3., 50., 3., 51.]));
        assert_eq!(gpa(2, 60., 3.), 25.5);
        BUFFER.with_borrow(|b| assert_eq!(&b[..3], &[6., 3., 129.]));
        assert!(gpa(usize::MAX, 0., 0.).is_nan());
    }
    #[test]
    fn atlas_never_relocks_a_practised_subject() {
        BUFFER.with_borrow_mut(|b| b[..4].copy_from_slice(&[0., 0., 0., 1.]));
        assert_eq!(atlas(4, 1.), 2);
        BUFFER.with_borrow(|b| assert_eq!(&b[..4], &[0., 1., 2., 0.]));
    }
}

// Input per question: consecutive successes (-1 unseen, 0 missed), days
// since the last answer. Output: readiness points and review priority.
#[unsafe(no_mangle)]
pub extern "C" fn practice(count: usize) -> bool {
    if count > CAPACITY / 2 {
        return false;
    }
    BUFFER.with_borrow_mut(|buf| {
        for row in buf[..count * 2].chunks_exact_mut(2) {
            let (stage, age) = (row[0], row[1]);
            if stage < 0. {
                row.copy_from_slice(&[0., 0.]);
            } else if stage == 0. {
                row.copy_from_slice(&[0., 300. + age.min(99.)]);
            } else {
                let index = (stage as usize).clamp(1, 4) - 1;
                let interval = [1., 3., 7., 14.][index];
                let late = age - interval;
                let points = [70., 85., 95., 100.][index];
                row[0] = points * (1. - late.max(0.) / (2. * interval)).max(0.);
                row[1] = if late >= 0. {
                    200. + (late / interval).min(99.)
                } else {
                    100. + late
                };
            }
        }
    });
    true
}
