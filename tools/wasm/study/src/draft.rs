//! Draft hints only. No reference text, scoring or network calls.
//! The caller normalizes both UTF-8 strings to NFC and locale-specific lower case.
use super::BUFFER;
use std::cell::RefCell;

const LIMIT: usize = 16384;
const TERMS: usize = 12;
thread_local! {
    static INPUT: RefCell<[u8; LIMIT]> = const { RefCell::new([0; LIMIT]) };
}

#[unsafe(no_mangle)]
pub extern "C" fn draft_buffer() -> *mut u8 {
    INPUT.with_borrow_mut(|input| input.as_mut_ptr())
}

fn words(text: &str) -> impl Iterator<Item = &str> {
    text.split(|c: char| !c.is_alphanumeric()).filter(|s| !s.is_empty())
}

fn keyword(word: &str) -> bool {
    word.chars().count() >= 3 && word.chars().any(char::is_alphabetic)
        && !matches!(word, "nədir" | "necə" | "hansı" | "hansıdır" | "niyə" | "üçün" |
            "izah" | "edin" | "haqqında" | "arasındakı" | "ilə" | "olan" | "bir" |
            "sual" | "the" | "and" | "what" | "how" | "why" | "are" | "explain" |
            "describe" | "define" | "between" | "for" | "which" | "that")
}

// Output: word count, term count, echo flag, then triples of byte offset,
// byte length and presence in the draft. Only offsets into the title leave Rust.
fn analyze(title: &str, answer: &str, out: &mut [f64]) {
    let count = words(answer).count();
    out[0] = count as f64;
    out[2] = (count > 0 && words(title).eq(words(answer))) as u8 as f64;
    let mut terms = [""; TERMS];
    let mut used = 0;
    for term in words(title) {
        if !keyword(term) || terms[..used].contains(&term) {
            continue;
        }
        terms[used] = term;
        let i = 3 + 3 * used;
        out[i] = (term.as_ptr() as usize - title.as_ptr() as usize) as f64;
        out[i+1] = term.len() as f64;
        out[i+2] = words(answer).any(|word| word == term) as u8 as f64;
        used += 1;
        if used == TERMS { break; }
    }
    out[1] = used as f64;
}

#[unsafe(no_mangle)]
pub extern "C" fn analyze_draft(title_len: usize, answer_len: usize) -> u32 {
    INPUT.with_borrow_mut(|input| {
        let size = title_len.saturating_add(answer_len);
        let mut ok = 0;
        if size <= LIMIT {
            let (title,answer) = input[..size].split_at(title_len);
            if let (Ok(q),Ok(a)) = (std::str::from_utf8(title),std::str::from_utf8(answer)) {
                BUFFER.with_borrow_mut(|out| analyze(q,a,out));
                ok = 1;
            }
        }
        input.fill(0);
        ok
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn terms_are_unique_and_match_whole_words() {
        let mut out = [0.; 3 + 3*TERMS];
        analyze("vergi və vergi dərəcəsi", "vergi dərəcəsinin təsiri", &mut out);
        assert_eq!(&out[..3], &[3.,2.,0.]);
        assert_eq!((out[5],out[8]),(1.,0.));
        analyze("tələb nədir?", "tələb nədir", &mut out);
        assert_eq!(&out[..3], &[2.,1.,1.]);
    }
}
