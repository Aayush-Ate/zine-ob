//! Save the page's print layout as a paginated A4 or Letter PDF, with selectable text.

use std::path::Path;
use tauri::WebviewWindow;

#[cfg(target_os = "macos")]
pub fn write(window: &WebviewWindow, target: &Path, letter: bool) -> Result<(), String> {
    use objc2::{msg_send, runtime::AnyObject};
    use objc2_app_kit::{NSPrintInfo, NSPrintJobSavingURL, NSPrintSaveJob, NSWindow};
    use objc2_foundation::{NSPoint, NSRect, NSSize, NSString, NSURL};
    use objc2_web_kit::WKWebView;
    use std::time::{Duration, Instant};

    // AppKit reports completion only to an Objective-C delegate, so print to a
    // scratch file and wait for that to be finished.
    let scratch = std::env::temp_dir().join(format!("zine-{}-{}.pdf", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos())));
    let _ = std::fs::remove_file(&scratch);
    let out = scratch.display().to_string();

    window
        .with_webview(move |webview| unsafe {
            let view: &WKWebView = &*webview.inner().cast();
            let ns_window: &NSWindow = &*webview.ns_window().cast();
            view.configuration().preferences().setShouldPrintBackgrounds(true);

            let sheet = if letter { NSSize::new(612.0, 792.0) } else { NSSize::new(595.28, 841.89) };
            let info = NSPrintInfo::new();
            info.setPaperSize(sheet);
            info.setTopMargin(0.0);
            info.setBottomMargin(0.0);
            info.setLeftMargin(0.0);
            info.setRightMargin(0.0);
            info.setJobDisposition(NSPrintSaveJob);
            let url = NSURL::fileURLWithPath(&NSString::from_str(&out));
            let settings = info.dictionary();
            let _: () = msg_send![&*settings, setObject: &*url, forKey: NSPrintJobSavingURL];

            let job = view.printOperationWithPrintInfo(&info);
            job.setShowsPrintPanel(false);
            job.setShowsProgressPanel(false);
            // WebKit lays the pages out from this frame; without one they are blank.
            if let Some(page) = job.view() {
                page.setFrame(NSRect::new(NSPoint::new(0.0, 0.0), sheet));
            }
            job.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                ns_window,
                None::<&AnyObject>,
                None,
                std::ptr::null_mut(),
            );
        })
        .map_err(|e| e.to_string())?;

    let started = Instant::now();
    while started.elapsed() < Duration::from_secs(60) {
        std::thread::sleep(Duration::from_millis(150));
        let Ok(bytes) = std::fs::read(&scratch) else { continue };
        if bytes[bytes.len().saturating_sub(32)..].windows(5).any(|w| w == b"%%EOF") {
            std::fs::write(target, bytes).map_err(|e| e.to_string())?;
            let _ = std::fs::remove_file(&scratch);
            return Ok(());
        }
    }
    Err("The PDF took too long to render.".into())
}

#[cfg(not(target_os = "macos"))]
pub fn write(_: &WebviewWindow, _: &Path, _: bool) -> Result<(), String> {
    Err("PDF export is only available on macOS. Print to PDF instead.".into())
}
