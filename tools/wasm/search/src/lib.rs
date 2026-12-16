//! Each trigram maps to a bit set of possible documents. The JS caller checks
//! exact substrings so collisions only add candidates, never false matches.
use std::cell::RefCell;

const BUCKETS: usize = 4096;

#[derive(Default)]
struct Index {
    text: Vec<u16>,
    postings: Vec<u32>,
    candidates: Vec<u32>,
}

thread_local! {
    static INDEX: RefCell<Index> = RefCell::default();
}

fn bucket(units: &[u16]) -> usize {
    (units[0] as usize * 961 + units[1] as usize * 31 + units[2] as usize) % BUCKETS
}

// Each catalogue gets its own module instance. Reuse one input buffer for
// indexing and queries, keeping strings and normalization in the browser.
#[unsafe(no_mangle)]
extern "C" fn init(count: usize, capacity: usize) -> *mut u16 {
    if count == 0 || count > 4096 || capacity > 131072 {
        return std::ptr::null_mut();
    }
    INDEX.with_borrow_mut(|index| {
        let words = count.div_ceil(32);
        index.postings = vec![0; words * BUCKETS];
        index.candidates = vec![0; words];
        index.text.resize(capacity, 0);
        index.text.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
extern "C" fn add(doc: usize, length: usize) {
    INDEX.with_borrow_mut(|index| {
        let words = index.candidates.len();
        for tri in index.text[..length].windows(3) {
            index.postings[bucket(tri) * words + doc / 32] |= 1 << (doc % 32);
        }
    })
}

#[unsafe(no_mangle)]
extern "C" fn begin() -> *const u32 {
    INDEX.with_borrow_mut(|index| {
        index.candidates.fill(u32::MAX);
        index.candidates.as_ptr()
    })
}

#[unsafe(no_mangle)]
extern "C" fn narrow(length: usize) {
    INDEX.with_borrow_mut(|index| {
        let words = index.candidates.len();
        for tri in index.text[..length].windows(3) {
            let start = bucket(tri) * words;
            for (i, word) in index.candidates.iter_mut().enumerate() {
                *word &= index.postings[start + i];
            }
        }
    })
}
