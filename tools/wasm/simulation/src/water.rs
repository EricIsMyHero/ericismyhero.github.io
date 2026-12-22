//! A tileable, warped Voronoi pattern for the aquarium's reflected light.
use std::f64::consts::TAU;

const N: usize = 480;
const AREA: usize = N * N;

fn texture() -> Vec<u8> {
    let mut seed = 677_u64;
    let mut next = || {
        seed = seed * 16807 % 2147483647;
        (seed * N as u64 / 2147483647) as usize
    };
    let mut nearest = vec![[1_000_000u32; 2]; AREA];
    for _ in 0..64 {
        let (a, b) = (next(), next());
        for j in 0..160 {
            let row = (b + j + N - 80) % N * N;
            for i in 0..160 {
                let pair = &mut nearest[row + (a + i + N - 80) % N];
                let d = ((i as i32 - 80).pow(2) + (j as i32 - 80).pow(2)) as u32;
                if d < pair[0] {
                    *pair = [d, pair[0]];
                } else if d < pair[1] {
                    pair[1] = d;
                }
            }
        }
    }

    // Precompute the periodic waves. At differences >=1024 opacity rounds to zero.
    let wave = |n: usize, period: f64| {
        (0..n)
            .map(|v| (v as f64 * TAU / period).sin())
            .collect::<Vec<_>>()
    };
    let horizontal = wave(N, 120.);
    let diagonal = wave(2 * N, 80.);
    let vertical = wave(N, 160.);
    let alpha: Vec<u8> = (0..1024)
        .map(|d| (120. * (-(d as f64) / 165.).exp()).round() as u8)
        .collect();
    let mut rgba = Vec::with_capacity(AREA * 4);
    let wrap = |v: f64| ((v + 0.5).floor() as i32 + N as i32) as usize % N;
    for y in 0..N {
        let dy = 4. * (y as f64 * TAU / 80.).cos();
        for x in 0..N {
            let u = wrap(x as f64 + 6. * horizontal[y] + 4. * diagonal[x + y]);
            let v = wrap(y as f64 + 9. * vertical[x] + dy);
            let [first, second] = nearest[v * N + u];
            rgba.extend_from_slice(&[
                191,
                255,
                248,
                alpha.get((second - first) as usize).copied().unwrap_or(0),
            ]);
        }
    }
    rgba
}

thread_local! { static TILE: Vec<u8> = texture(); }

#[unsafe(no_mangle)]
pub extern "C" fn caustics() -> *const u8 {
    TILE.with(|tile| tile.as_ptr())
}

#[cfg(test)]
mod tests {
    #[test]
    fn texture_has_light_and_shadow() {
        let data = super::texture();
        assert_eq!(data.len(), 480 * 480 * 4);
        let mut opacity = data.iter().skip(3).step_by(4);
        assert_eq!(opacity.clone().max(), Some(&120));
        assert!(opacity.any(|a| *a == 0));
    }
}
