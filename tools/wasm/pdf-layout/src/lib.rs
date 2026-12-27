//! Order PDF.js fragments without copying PDF bytes or text into WebAssembly.
use std::cell::RefCell;

#[repr(C)]
#[derive(Default, Clone, Copy)]
struct Fragment {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    utf16_len: f64,
}

#[derive(Default)]
struct Page {
    fragments: Vec<Fragment>,
    order: Vec<u32>,
}

thread_local! {
    static PAGE: RefCell<Page> = RefCell::default();
}

// The caller fills this buffer synchronously before calling layout. A zero
// pointer means the page should stay on the JS path. Bound retained capacity.
#[unsafe(no_mangle)]
extern "C" fn prepare(count: usize) -> *mut Fragment {
    if !(1..=16384).contains(&count) {
        return std::ptr::null_mut();
    }
    PAGE.with_borrow_mut(|page| {
        page.fragments.resize(count, Fragment::default());
        page.fragments.as_mut_ptr()
    })
}

// Return a view valid until the next page. Each word encodes the original
// fragment index in the upper bits and a prefix (0 none, 1 space, 2 line).
#[unsafe(no_mangle)]
extern "C" fn layout(column_gap: f64, y_ratio: f64, word_ratio: f64) -> *const u32 {
    arrange(column_gap, y_ratio, word_ratio, false)
}

// The written-exam server has distinct layout rules. It reads a single column,
// uses the incoming fragment's height for each comparison and a fixed word gap.
#[unsafe(no_mangle)]
extern "C" fn layout_written() -> *const u32 {
    arrange(f64::INFINITY, 0.4, 0.0, true)
}

// Look for a clear vertical gutter near the middle of a private quiz.
// The caller also checks for question headings and choices on both sides.
#[cfg(feature = "server")]
#[unsafe(no_mangle)]
extern "C" fn quiz_gutter(width: f64) -> f64 {
    PAGE.with_borrow_mut(|page| {
        let Page { fragments, order } = page;
        order.clear();
        order.extend(0..fragments.len() as u32);
        order.sort_unstable_by(|&a, &b| {
            fragments[a as usize].x.total_cmp(&fragments[b as usize].x)
        });
        let mut edge = width * 0.38;
        let mut best = width * 0.02;
        let mut split = 0.0;
        for &i in order.iter() {
            let item = fragments[i as usize];
            let right = item.x.min(width * 0.62);
            if right - edge > best {
                best = right - edge;
                split = (right + edge) / 2.0;
            }
            edge = edge.max(item.x + item.width.max(0.0));
            if edge >= width * 0.62 {
                break;
            }
        }
        split
    })
}

// A connected run of occupied bins cannot contain a column break:
// neighboring bins span at most 0.8 * gap. Leave sparse pages, unusual
// coordinates and ambiguous layouts to the exact stable sort.
fn connected_x(fragments: &[Fragment], min_x: f64, max_x: f64, gap: f64) -> bool {
    if gap < 1.0 || max_x - min_x > 12.0 * gap {
        return false;
    }
    let scale = 2.5 / gap;
    let last = ((max_x - min_x) * scale) as u32;
    if last >= 32 {
        return false;
    }
    // A subset connecting both endpoints is sufficient. Extra fragments
    // inside the span can only shorten gaps. Bound work on sparse pages.
    let mut occupied = 1u32 | (1 << last);
    for fragment in fragments.iter().take(64) {
        let bin = ((fragment.x - min_x) * scale) as u32;
        if bin >= 32 {
            return false;
        }
        occupied |= 1 << bin;
    }
    // The minimum always occupies bit zero.
    occupied & occupied.wrapping_add(1) == 0
}

fn arrange(column_gap: f64, y_ratio: f64, word_ratio: f64, written: bool) -> *const u32 {
    PAGE.with_borrow_mut(|page| {
        let Page { fragments, order } = page;
        order.clear();
        order.extend(0..fragments.len() as u32);
        let at = |i: u32| &fragments[i as usize];
        let by_x = |&a: &u32, &b: &u32| at(a).x.partial_cmp(&at(b).x).unwrap();

        // Most quiz pages are single-column and already in reading order.
        // No gap can exceed the full horizontal span of the starting points.
        let (mut min_x, mut max_x) = (f64::INFINITY, f64::NEG_INFINITY);
        for fragment in fragments.iter() {
            min_x = min_x.min(fragment.x);
            max_x = max_x.max(fragment.x);
        }
        let mut split = order.len();
        if order.len() >= 6
            && max_x - min_x > column_gap
            && !connected_x(fragments, min_x, max_x, column_gap)
        {
            order.sort_by(by_x);
            let mut widest = column_gap;
            for i in 1..order.len() {
                let gap = at(order[i]).x - at(order[i - 1]).x;
                if gap > widest {
                    widest = gap;
                    split = i;
                }
            }
        }

        // Stable sorts preserve source order when fragments overlap.
        let (left, right) = order.split_at_mut(split);
        for column in [left, right] {
            // Equal baselines use the leftmost height for line tolerance.
            column.sort_by(|&a, &b| {
                at(b)
                    .y
                    .partial_cmp(&at(a).y)
                    .unwrap()
                    .then_with(|| by_x(&a, &b))
            });
            let mut start = 0;
            while start < column.len() {
                let anchor = at(column[start]);
                let tolerance = (anchor.height * y_ratio).max(3.0);
                let mut end = start + 1;
                while end < column.len() {
                    let next = at(column[end]);
                    let limit = if written {
                        (next.height * y_ratio).max(2.0)
                    } else {
                        tolerance
                    };
                    if (next.y - anchor.y).abs() > limit {
                        break;
                    }
                    end += 1;
                }
                let line = &mut column[start..end];
                line.sort_by(by_x);
                let mut prev = at(line[0]);
                for (n, index) in line.iter_mut().enumerate() {
                    let current = at(*index);
                    let gap = current.x - (prev.x + prev.width);
                    let threshold = if written {
                        1.0
                    } else {
                        (prev.width / prev.utf16_len * word_ratio).max(0.5)
                    };
                    let prefix = if n == 0 {
                        2
                    } else {
                        u32::from(gap > threshold)
                    };
                    *index = (*index << 2) | prefix;
                    prev = current;
                }
                start = end;
            }
        }
        order.as_ptr()
    })
}

#[cfg(feature = "server")]
mod headings;
