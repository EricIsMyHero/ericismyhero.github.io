//! Visual particles only. One shared buffer is advanced and compacted in place.
use std::cell::RefCell;

const CAPACITY: usize = 460;

#[repr(C)]
#[derive(Default, Clone, Copy)]
struct Particle {
    x: f64,
    y: f64,
    z: f64,
    vx: f64,
    vy: f64,
    vz: f64,
    age: f64,
    life: f64,
    gravity: f64,
    sprite: f64,
}

thread_local! {
    static POOL: RefCell<Vec<Particle>> = RefCell::new(vec![Particle::default(); CAPACITY]);
}

#[unsafe(no_mangle)]
extern "C" fn buffer() -> *mut Particle {
    POOL.with_borrow_mut(|pool| pool.as_mut_ptr())
}

#[unsafe(no_mangle)]
extern "C" fn advance(count: usize, dt: f64) -> usize {
    POOL.with_borrow_mut(|pool| {
        let mut live = 0;
        for i in 0..count {
            let p = &mut pool[i];
            p.age += dt;
            if p.age >= p.life {
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.z += p.vz * dt;
            p.vy -= p.gravity * dt;
            if p.y < 0.2 && p.gravity > 0.0 {
                p.y = 0.2;
                p.vy = (-p.vy * 0.33).max(0.12);
                p.vx *= 0.68;
                p.vz *= 0.68;
            }
            p.sprite = i as f64;
            if live != i {
                pool[live] = pool[i];
            }
            live += 1;
        }
        live
    })
}
