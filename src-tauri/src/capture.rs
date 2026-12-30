//! Takes a picture of CS2 every second or so while a match is being watched, and keeps
//! the few that matter. Pictures stay in memory and are never written to disk.
//! It looks at the screen like recording software does, and never opens the game process.

use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine};
use image::{codecs::jpeg::JpegEncoder, imageops, RgbImage};
use serde::Serialize;
use tauri::State;

const EVERY: Duration = Duration::from_millis(1500);
const RECENT: usize = 4;
const PER_ROUND: usize = 6;
const WIDTH: u32 = 1280;

#[derive(Clone)]
pub struct Shot {
    pub label: String,
    pub jpeg: Arc<Vec<u8>>,
}

#[derive(Default)]
struct Inner {
    match_id: String,
    /// Changes on every start and stop, so an old capture thread knows to finish.
    run: u64,
    active: bool,
    recent: VecDeque<Arc<Vec<u8>>>,
    kept: HashMap<u32, Vec<Shot>>,
    last: Option<Arc<Vec<u8>>>,
    error: Option<String>,
}

#[derive(Default, Clone)]
pub struct Watcher(Arc<Mutex<Inner>>);

impl Watcher {
    fn start(&self, match_id: &str) -> Option<u64> {
        let mut s = self.0.lock().unwrap();
        if s.active && s.match_id == match_id {
            return None;
        }
        if s.match_id != match_id {
            s.kept.clear();
            s.match_id = match_id.to_string();
        }
        s.recent.clear();
        s.error = None;
        s.active = true;
        s.run += 1;
        Some(s.run)
    }

    fn stop(&self) {
        let mut s = self.0.lock().unwrap();
        s.active = false;
        s.run += 1;
        s.recent.clear();
    }

    /// Stores a new picture. Returns false once this run is over.
    fn push(&self, run: u64, picture: Result<Option<Vec<u8>>, String>) -> bool {
        let mut s = self.0.lock().unwrap();
        if !s.active || s.run != run {
            return false;
        }
        match picture {
            Ok(Some(jpeg)) => {
                let jpeg = Arc::new(jpeg);
                s.error = None;
                s.last = Some(jpeg.clone());
                s.recent.push_back(jpeg);
                while s.recent.len() > RECENT {
                    s.recent.pop_front();
                }
            }
            Ok(None) => {}
            Err(e) => s.error = Some(e),
        }
        true
    }

    fn mark(&self, round: u32, label: &str, count: usize) {
        let mut s = self.0.lock().unwrap();
        let skip = s.recent.len().saturating_sub(count);
        let picked: Vec<_> = s.recent.iter().skip(skip).cloned().collect();
        let kept = s.kept.entry(round).or_default();
        for jpeg in picked {
            // The same picture can match two events, such as a kill followed by a death.
            if kept.len() < PER_ROUND && !kept.iter().any(|k| Arc::ptr_eq(&k.jpeg, &jpeg)) {
                kept.push(Shot { label: format!("Round {round}, {label}"), jpeg });
            }
        }
    }

    /// The pictures kept for these rounds, in the order asked for.
    pub fn shots(&self, match_id: &str, rounds: &[u32], max: usize) -> Vec<Shot> {
        let s = self.0.lock().unwrap();
        if s.match_id != match_id {
            return Vec::new();
        }
        rounds.iter().filter_map(|r| s.kept.get(r)).flatten().take(max).cloned().collect()
    }
}

/// Shrinks a picture (blue, green, red, unused) to a size the AI reads well.
fn to_jpeg(bgra: &[u8], width: u32, height: u32) -> Result<Vec<u8>, String> {
    let rgb: Vec<u8> = bgra.chunks_exact(4).flat_map(|p| [p[2], p[1], p[0]]).collect();
    let full = RgbImage::from_raw(width, height, rgb).ok_or("The picture was incomplete.")?;
    let small = if width > WIDTH { imageops::thumbnail(&full, WIDTH, height * WIDTH / width) } else { full };
    let mut out = Vec::new();
    JpegEncoder::new_with_quality(&mut out, 78).encode_image(&small).map_err(|e| e.to_string())?;
    Ok(out)
}

#[cfg(windows)]
mod screen {
    use windows_capture::dxgi_duplication_api::{DxgiDuplicationApi, DxgiDuplicationFormat, Error};
    use windows_capture::window::Window;

    #[derive(Default)]
    pub struct Camera(Option<DxgiDuplicationApi>);

    impl Camera {
        /// A picture of the game, or None when CS2 is not the window in front.
        pub fn take(&mut self) -> Result<Option<Vec<u8>>, String> {
            // Only the window title is read, and only CS2 is ever captured.
            let front = Window::foreground().ok().filter(|w| w.title().is_ok_and(|t| t.trim() == "Counter-Strike 2"));
            let Some(monitor) = front.and_then(|w| w.monitor()) else {
                self.0 = None;
                return Ok(None);
            };
            if self.0.is_none() {
                self.0 = Some(DxgiDuplicationApi::new_options(monitor, &[DxgiDuplicationFormat::Bgra8]).map_err(|e| e.to_string())?);
            }
            let api = self.0.as_mut().unwrap();
            let result = match api.acquire_next_frame(200) {
                Ok(frame) if frame.frame_info().LastPresentTime == 0 => Ok(None),
                Ok(mut frame) => {
                    let (w, h) = (frame.width(), frame.height());
                    let mut spare = Vec::new();
                    frame
                        .buffer()
                        .map_err(|e| e.to_string())
                        .and_then(|b| super::to_jpeg(b.as_nopadding_buffer(&mut spare), w, h))
                        .map(Some)
                }
                Err(Error::Timeout) => Ok(None),
                Err(Error::AccessLost) => {
                    self.0 = None; // happens when the game changes display mode; try again next time
                    return Ok(None);
                }
                Err(e) => Err(e.to_string()),
            };
            if result.is_err() {
                self.0 = None;
            }
            result
        }
    }
}

#[cfg(not(windows))]
mod screen {
    #[derive(Default)]
    pub struct Camera;
    impl Camera {
        pub fn take(&mut self) -> Result<Option<Vec<u8>>, String> {
            // A plain picture stands in for the game when developing on another system.
            super::to_jpeg(&[90u8; 1600 * 900 * 4], 1600, 900).map(Some)
        }
    }
}

#[tauri::command]
pub fn watch_start(watcher: State<Watcher>, match_id: String) {
    let Some(run) = watcher.start(&match_id) else { return };
    let watcher = watcher.inner().clone();
    std::thread::spawn(move || {
        let mut camera = screen::Camera::default();
        while watcher.push(run, camera.take()) {
            std::thread::sleep(EVERY);
        }
    });
}

#[tauri::command]
pub fn watch_stop(watcher: State<Watcher>) {
    watcher.stop();
}

#[tauri::command]
pub fn watch_mark(watcher: State<Watcher>, round: u32, label: String, count: usize) {
    watcher.mark(round, &label, count);
}

#[derive(Serialize)]
pub struct Seen {
    picture: Option<String>,
    error: Option<String>,
}

/// The newest picture, so the player can check what the coach sees.
#[tauri::command]
pub fn last_seen(watcher: State<Watcher>) -> Seen {
    let s = watcher.0.lock().unwrap();
    Seen {
        picture: s.last.as_ref().map(|j| format!("data:image/jpeg;base64,{}", STANDARD.encode(j.as_slice()))),
        error: s.error.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_moments_that_matter() {
        let w = Watcher::default();
        let run = w.start("m1").unwrap();
        assert!(w.start("m1").is_none());
        for i in 0..6u8 {
            assert!(w.push(run, Ok(Some(vec![i]))));
        }
        w.mark(3, "kill", 1);
        w.mark(3, "just before you died", 3);
        let got = w.shots("m1", &[3], 10);
        assert_eq!(got.iter().map(|s| s.jpeg[0]).collect::<Vec<_>>(), vec![5, 3, 4]);
        assert_eq!(got[0].label, "Round 3, kill");
        assert!(w.shots("other", &[3], 10).is_empty());
        w.stop();
        assert!(!w.push(run, Ok(None)));
        assert_eq!(w.shots("m1", &[3], 2).len(), 2); // still there for the review
        w.start("m2");
        assert!(w.shots("m2", &[3], 10).is_empty());
    }

    #[test]
    fn makes_a_small_jpeg_with_the_right_colours() {
        let blue: Vec<u8> = [255, 0, 0, 0].repeat(2560 * 1440);
        let img = image::load_from_memory(&to_jpeg(&blue, 2560, 1440).unwrap()).unwrap().to_rgb8();
        assert_eq!(img.dimensions(), (1280, 720));
        let p = img.get_pixel(600, 300);
        assert!(p[2] > 240 && p[0] < 15);
    }
}
