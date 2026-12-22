use super::BUFFER;
use std::cell::RefCell;

// Return positive distance only when the ball passes the opening.
#[unsafe(no_mangle)]
pub extern "C" fn ring(
    mut x: f64,
    mut y: f64,
    mut vx: f64,
    mut vy: f64,
    dt: f64,
    radius: f64,
    gap: f64,
    width: f64,
) -> f64 {
    x += vx * dt;
    y += vy * dt;
    let distance = x.hypot(y);
    let mut passed = 0.;
    if distance >= radius && distance > 0. {
        let offset = y.atan2(x) - gap;
        if offset.sin().atan2(offset.cos()).abs() < width {
            passed = distance;
        } else {
            let (nx, ny) = (x / distance, y / distance);
            let outward = (vx * nx + vy * ny).max(0.);
            vx -= 2. * outward * nx;
            vy -= 2. * outward * ny;
            x = nx * (radius - 0.15);
            y = ny * (radius - 0.15);
        }
    }
    BUFFER.with_borrow_mut(|b| b[..4].copy_from_slice(&[x, y, vx, vy]));
    passed
}

#[unsafe(no_mangle)]
pub extern "C" fn tower(
    power: f64,
    charge: f64,
    held: u32,
    age: f64,
    dt: f64,
    hold: f64,
    duration: f64,
) -> u32 {
    let next_charge = if held != 0 {
        (charge + dt).min(hold)
    } else {
        charge
    };
    BUFFER.with_borrow_mut(|b| {
        b[..3].copy_from_slice(&[(power - dt).max(0.), next_charge, age + dt])
    });
    (age + dt >= duration) as u32
}

const COLS: usize = 49;
const ROWS: usize = 17;
const LEN: usize = COLS * ROWS * 3;

// The rest shape is shared by all koi. Each column needs just one sine per frame.
fn rest() -> [f32; LEN] {
    let mut points = [0.; LEN];
    for i in 0..COLS * ROWS {
        let x = ((i % COLS) as f64 / 48. - 0.5) as f32;
        let y = (0.2 - (i / COLS) as f64 * 0.025) as f32;
        let r = 0.115
            * (1. - ((x as f64 + 0.5 - 0.28) / 0.53).powi(2))
                .max(0.)
                .sqrt();
        let z = (r * r - (y as f64).powi(2)).max(0.).sqrt() as f32;
        points[i * 3..i * 3 + 3].copy_from_slice(&[x, y, z]);
    }
    points
}

thread_local! {
    static MESH: RefCell<[f32;LEN]> = RefCell::new(rest());
}

#[unsafe(no_mangle)]
pub extern "C" fn spine(phase: f64) -> *const f32 {
    MESH.with_borrow_mut(|points| {
        for col in 0..COLS {
            let t = points[col * 3] as f64 + 0.5;
            let dy = (0.012 + 0.115 * t * t) * (phase - 5. * t).sin();
            for row in 0..ROWS {
                let y = (0.2 - row as f64 * 0.025) as f32;
                points[(row * COLS + col) * 3 + 1] = (y as f64 + dy) as f32;
            }
        }
        points.as_ptr()
    })
}

// Input: normalized x/y pairs for the school. Output: new pose for one fish.
// The host updates in order so each fish sees the preceding fish's new pose.
#[unsafe(no_mangle)]
pub extern "C" fn swim(
    count: usize,
    index: usize,
    w: f64,
    h: f64,
    length: f64,
    goal_x: f64,
    goal_y: f64,
    mut angle: f64,
    phase: f64,
    dt: f64,
    feeding: u32,
) -> u32 {
    if index >= count || count > super::CAPACITY / 2 || w <= 0. || h <= 0. {
        return 0;
    }
    BUFFER.with_borrow_mut(|b| {
        let (x, y) = (b[2 * index], b[2 * index + 1]);
        let (mut dx, mut dy) = ((goal_x - x) * w, (goal_y - y) * h);
        let (space, effort) = if feeding != 0 {
            (length * 0.25, 1.9)
        } else {
            (length * 0.59, 1.)
        };
        for (i, other) in b[..count * 2].chunks_exact(2).enumerate() {
            if i == index {
                continue;
            }
            let (ax, ay) = ((x - other[0]) * w, (y - other[1]) * h);
            let distance = ax.hypot(ay).max(1.);
            if distance < space {
                dx += ax * (space - distance) * 4. / distance;
                dy += ay * (space - distance) * 4. / distance;
            }
        }
        let delta = dy.atan2(dx) - angle;
        let turn = delta.sin().atan2(delta.cos());
        angle += (turn * 2.2).clamp(-1.6, 1.6) * dt * effort;
        let speed = length
            * (0.22 + 0.05 * phase.cos())
            * effort
            * if turn.abs() > 1.4 { 0.32 } else { 1. };
        let (sin, cos) = angle.sin_cos();
        b[0] = (x + speed * cos * dt / w).clamp(0.18, 0.82);
        b[1] = (y + speed * sin * dt / h).clamp(0.18, 0.82);
        b[2] = angle;
        b[3] = phase + dt * (2.6 + index as f64 * 0.2) * effort;
        (feeding != 0 && (dx - length * 0.4 * cos).hypot(dy - length * 0.4 * sin) < length * 0.17)
            as u32
    })
}
