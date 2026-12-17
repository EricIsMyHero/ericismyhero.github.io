//! Server only. Each visible line is described by five numbers from written-pdf.js.
//! A nonzero style identifies a numbered line, in first occurrence order.
use std::cell::RefCell;

const BODY: u32 = 1;
const LEADER: u32 = 2;
const DIRECTIVE: u32 = 4;
const ANSWER: u32 = 8;

#[repr(C)]
#[derive(Default, Clone, Copy)]
struct Line {
    size: f64,
    style: f64,
    number: f64,
    page: f64,
    flags: f64,
}

impl Line {
    fn has(&self, flag: u32) -> bool {
        self.flags as u32 & flag != 0
    }
}

#[derive(Default)]
struct Style {
    size: f64,
    numbers: Vec<u32>,
    pages: Vec<u32>,
}

fn distinct(values: &mut Vec<u32>) -> usize {
    values.sort_unstable();
    values.dedup();
    values.len()
}

fn thresholds(lines: &[Line]) -> (usize, f64) {
    let mut sizes = Vec::new();
    let mut styles = vec![Style::default()];
    for line in lines {
        if line.has(BODY) {
            sizes.push(line.size);
        }
        let id = line.style as usize;
        if id == 0 {
            continue;
        }
        if id == styles.len() {
            styles.push(Style::default());
        }
        let group = &mut styles[id];
        group.size = line.size;
        group.numbers.push(line.number as u32);
        group.pages.push(line.page as u32);
    }

    let (mut primary, mut best) = (0, f64::NEG_INFINITY);
    for (id, group) in styles.iter_mut().enumerate().skip(1) {
        let numbers = distinct(&mut group.numbers);
        if numbers >= 3 {
            let score = 2.0 * (numbers + distinct(&mut group.pages)) as f64 + group.size;
            // Strict comparison retains the first style when scores tie.
            if score > best {
                primary = id;
                best = score;
            }
        }
    }
    let mut body = 11.0;
    if !sizes.is_empty() {
        let mid = sizes.len() / 2;
        let median = *sizes.select_nth_unstable_by(mid, f64::total_cmp).1;
        if median != 0.0 {
            body = median;
        }
    }
    (primary, (body * 1.25_f64).max(12.0))
}

fn classify(lines: &[Line], mask: &mut [u8]) {
    let (primary, minimum) = thresholds(lines);
    for (i, line) in lines.iter().enumerate() {
        let numbered = line.style != 0.0 && !line.has(LEADER);
        mask[i] = u8::from(
            numbered
                && (line.style as usize == primary
                    || line.size >= minimum
                    || line.has(DIRECTIVE)
                    || lines[i + 1..]
                        .iter()
                        .take(4)
                        .take_while(|next| next.style == 0.0)
                        .any(|next| next.has(ANSWER))),
        );
    }
}

#[derive(Default)]
struct Document {
    lines: Vec<Line>,
    mask: Vec<u8>,
}

thread_local! {
    static DOCUMENT: RefCell<Document> = RefCell::default();
}

#[unsafe(no_mangle)]
extern "C" fn prepare_headings(count: usize) -> *mut Line {
    if !(1..=32768).contains(&count) {
        return std::ptr::null_mut();
    }
    DOCUMENT.with_borrow_mut(|doc| {
        doc.lines.resize(count, Line::default());
        doc.lines.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
extern "C" fn select_headings() -> *const u8 {
    DOCUMENT.with_borrow_mut(|doc| {
        let Document { lines, mask } = doc;
        mask.resize(lines.len(), 0);
        classify(lines, mask);
        mask.as_ptr()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn upper_median_excludes_short_lines_and_leaders_never_start_questions() {
        let body = |size| Line {
            size,
            flags: BODY as f64,
            ..Line::default()
        };
        let heading = |size| Line {
            size,
            style: 1.0,
            ..Line::default()
        };
        let lines = [
            body(10.0),
            body(12.0),
            heading(14.9),
            heading(15.0),
            Line {
                flags: (LEADER | DIRECTIVE) as f64,
                ..heading(20.0)
            },
        ];
        let mut mask = [0; 5];
        classify(&lines, &mut mask);
        assert_eq!(mask, [0, 0, 0, 1, 0]);
    }

    #[test]
    fn answer_lookahead_stops_at_the_next_number_and_after_four_lines() {
        let heading = Line {
            style: 1.0,
            ..Line::default()
        };
        let blank = Line::default();
        let answer = Line {
            flags: ANSWER as f64,
            ..blank
        };
        let lines = [
            heading, heading, blank, blank, blank, answer, heading, blank, blank, blank, blank,
            answer,
        ];
        let mut mask = [0; 12];
        classify(&lines, &mut mask);
        assert_eq!(mask, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    }
}
