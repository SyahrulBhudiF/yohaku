use std::borrow::Cow;

use gif::{DisposalMethod, Encoder, Frame, Repeat};

use crate::limits::{
    MAX_GIF_COLORS, MAX_GIF_OUTPUT_BYTES, MAX_GIF_PIXELS, MAX_GIF_SIDE, MIN_GIF_COLORS,
};
use crate::quantize::WuQuantizer;

/// Per-channel delta treated as unchanged against the previous rendered canvas.
/// Absorbs subtle VP8/H.264 shimmer on static backgrounds without visible drift.
const DIFF_TOLERANCE: i16 = 3;

#[inline]
fn is_unchanged(r: u8, g: u8, b: u8, pr: u8, pg: u8, pb: u8) -> bool {
    (r as i16 - pr as i16).abs() <= DIFF_TOLERANCE
        && (g as i16 - pg as i16).abs() <= DIFF_TOLERANCE
        && (b as i16 - pb as i16).abs() <= DIFF_TOLERANCE
}

pub struct GifStream {
    encoder: Option<Encoder<Vec<u8>>>,
    width: u16,
    height: u16,
    max_colors: usize,
    frame_count: u32,
    quantizer: WuQuantizer,
    prev_rgb: Vec<u8>,
    indexed: Vec<u8>,
    palette: Vec<u8>,
}

impl GifStream {
    pub fn new(width: u16, height: u16, max_colors: u16) -> Result<Self, String> {
        let w = width as usize;
        let h = height as usize;

        if width == 0 || height == 0 || width > MAX_GIF_SIDE || height > MAX_GIF_SIDE {
            return Err("GIF dimensions exceed the allowed size.".into());
        }

        let pixels = w
            .checked_mul(h)
            .ok_or_else(|| "GIF dimensions overflowed.".to_string())?;

        if pixels > MAX_GIF_PIXELS {
            return Err("GIF pixel count exceeds the allowed size.".into());
        }

        let colors = (max_colors as usize).clamp(MIN_GIF_COLORS, MAX_GIF_COLORS);
        let out = Vec::with_capacity(pixels.min(262_144));
        let mut encoder = Encoder::new(out, width, height, &[])
            .map_err(|err| format!("Could not initialize GIF encoder: {err}"))?;

        encoder
            .set_repeat(Repeat::Infinite)
            .map_err(|err| format!("Could not configure GIF looping: {err}"))?;

        Ok(Self {
            encoder: Some(encoder),
            width,
            height,
            max_colors: colors,
            frame_count: 0,
            quantizer: WuQuantizer::new(),
            prev_rgb: vec![0; pixels * 3],
            indexed: Vec::with_capacity(pixels),
            palette: Vec::with_capacity(colors * 3),
        })
    }

    pub fn write_frame(&mut self, rgba: &[u8], delay_cs: u16) -> Result<(), String> {
        let w = self.width as usize;
        let h = self.height as usize;
        let expected_len = w * h * 4;

        if rgba.len() != expected_len {
            return Err("Frame RGBA byte length does not match GIF dimensions.".into());
        }

        if self.encoder.is_none() {
            return Err("GIF encoder has already finished.".into());
        }

        if self.frame_count == 0 {
            self.write_initial_frame(rgba, delay_cs)?;
        } else {
            self.write_diff_frame(rgba, delay_cs)?;
        }

        self.frame_count += 1;

        if let Some(encoder) = self.encoder.as_ref() {
            if encoder.get_ref().len() > MAX_GIF_OUTPUT_BYTES {
                return Err("GIF output exceeded the maximum allowed size.".into());
            }
        }

        Ok(())
    }

    pub fn finish(&mut self) -> Result<Vec<u8>, String> {
        let encoder = self
            .encoder
            .take()
            .ok_or_else(|| "GIF encoder has already finished.".to_string())?;
        let bytes = encoder
            .into_inner()
            .map_err(|err| format!("Could not finalize GIF stream: {err}"))?;

        if bytes.len() > MAX_GIF_OUTPUT_BYTES {
            return Err("GIF output exceeded the maximum allowed size.".into());
        }

        Ok(bytes)
    }

    fn write_initial_frame(&mut self, rgba: &[u8], delay_cs: u16) -> Result<(), String> {
        let pixels = (self.width as usize) * (self.height as usize);

        self.quantizer.clear_histogram();
        for px in rgba.chunks_exact(4) {
            self.quantizer.add_rgb(px[0], px[1], px[2]);
        }

        self.quantizer
            .build_palette(self.max_colors, &mut self.palette);
        self.indexed.clear();
        self.indexed.reserve(pixels);

        for (pixel_idx, px) in rgba.chunks_exact(4).enumerate() {
            let color_idx = self.quantizer.lookup(px[0], px[1], px[2]);
            self.indexed.push(color_idx);

            let pal_off = (color_idx as usize) * 3;
            let dst_off = pixel_idx * 3;
            self.prev_rgb[dst_off] = self.palette[pal_off];
            self.prev_rgb[dst_off + 1] = self.palette[pal_off + 1];
            self.prev_rgb[dst_off + 2] = self.palette[pal_off + 2];
        }

        let frame = Frame {
            delay: delay_cs,
            dispose: DisposalMethod::Keep,
            transparent: None,
            needs_user_input: false,
            top: 0,
            left: 0,
            width: self.width,
            height: self.height,
            interlaced: false,
            palette: Some(self.palette.clone()),
            buffer: Cow::Borrowed(&self.indexed),
        };

        self.encoder
            .as_mut()
            .ok_or_else(|| "GIF encoder unavailable.".to_string())?
            .write_frame(&frame)
            .map_err(|err| format!("Could not write GIF frame: {err}"))
    }

    fn write_diff_frame(&mut self, rgba: &[u8], delay_cs: u16) -> Result<(), String> {
        let w = self.width as usize;
        let h = self.height as usize;

        let mut min_x = w;
        let mut max_x = 0usize;
        let mut min_y = h;
        let mut max_y = 0usize;
        let mut changed = 0usize;

        for y in 0..h {
            let row_px = y * w;
            for x in 0..w {
                let p = row_px + x;
                let s = p * 4;
                let d = p * 3;
                if !is_unchanged(
                    rgba[s],
                    rgba[s + 1],
                    rgba[s + 2],
                    self.prev_rgb[d],
                    self.prev_rgb[d + 1],
                    self.prev_rgb[d + 2],
                ) {
                    min_x = min_x.min(x);
                    max_x = max_x.max(x);
                    min_y = min_y.min(y);
                    max_y = max_y.max(y);
                    changed += 1;
                }
            }
        }

        // Identical frame: emit a 1×1 transparent keep-disposal frame to preserve timing & frame count.
        if changed == 0 {
            let frame = Frame {
                delay: delay_cs,
                dispose: DisposalMethod::Keep,
                transparent: Some(0),
                needs_user_input: false,
                top: 0,
                left: 0,
                width: 1,
                height: 1,
                interlaced: false,
                palette: Some(vec![0, 0, 0, 0, 0, 0]),
                buffer: Cow::Borrowed(&[0u8]),
            };

            return self
                .encoder
                .as_mut()
                .ok_or_else(|| "GIF encoder unavailable.".to_string())?
                .write_frame(&frame)
                .map_err(|err| format!("Could not write GIF frame: {err}"));
        }

        let rect_w = max_x - min_x + 1;
        let rect_h = max_y - min_y + 1;
        let rect_pixels = rect_w * rect_h;
        let has_transparent = changed < rect_pixels;
        let palette_limit = if has_transparent {
            (self.max_colors - 1).max(1)
        } else {
            self.max_colors
        };

        self.quantizer.clear_histogram();
        for y in min_y..=max_y {
            let row_px = y * w;
            for x in min_x..=max_x {
                let p = row_px + x;
                let s = p * 4;
                if has_transparent {
                    let d = p * 3;
                    if is_unchanged(
                        rgba[s],
                        rgba[s + 1],
                        rgba[s + 2],
                        self.prev_rgb[d],
                        self.prev_rgb[d + 1],
                        self.prev_rgb[d + 2],
                    ) {
                        continue;
                    }
                }
                self.quantizer.add_rgb(rgba[s], rgba[s + 1], rgba[s + 2]);
            }
        }

        let pal_count = self
            .quantizer
            .build_palette(palette_limit, &mut self.palette);
        let transparent_idx = if has_transparent {
            self.palette.extend_from_slice(&[0, 0, 0]);
            Some(pal_count as u8)
        } else {
            None
        };

        self.indexed.clear();
        self.indexed.reserve(rect_pixels);

        for y in min_y..=max_y {
            let row_px = y * w;
            for x in min_x..=max_x {
                let p = row_px + x;
                let s = p * 4;
                let d = p * 3;
                let (r, g, b) = (rgba[s], rgba[s + 1], rgba[s + 2]);

                if let Some(t_idx) = transparent_idx {
                    if is_unchanged(
                        r,
                        g,
                        b,
                        self.prev_rgb[d],
                        self.prev_rgb[d + 1],
                        self.prev_rgb[d + 2],
                    ) {
                        self.indexed.push(t_idx);
                        continue;
                    }
                }

                let color_idx = self.quantizer.lookup(r, g, b);
                self.indexed.push(color_idx);

                let pal_off = (color_idx as usize) * 3;
                self.prev_rgb[d] = self.palette[pal_off];
                self.prev_rgb[d + 1] = self.palette[pal_off + 1];
                self.prev_rgb[d + 2] = self.palette[pal_off + 2];
            }
        }

        let frame = Frame {
            delay: delay_cs,
            dispose: DisposalMethod::Keep,
            transparent: transparent_idx,
            needs_user_input: false,
            top: min_y as u16,
            left: min_x as u16,
            width: rect_w as u16,
            height: rect_h as u16,
            interlaced: false,
            palette: Some(self.palette.clone()),
            buffer: Cow::Borrowed(&self.indexed),
        };

        self.encoder
            .as_mut()
            .ok_or_else(|| "GIF encoder unavailable.".to_string())?
            .write_frame(&frame)
            .map_err(|err| format!("Could not write GIF frame: {err}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gif::DecodeOptions;

    fn solid_rgba(w: usize, h: usize, rgb: [u8; 3]) -> Vec<u8> {
        let mut out = Vec::with_capacity(w * h * 4);
        for _ in 0..(w * h) {
            out.extend_from_slice(&[rgb[0], rgb[1], rgb[2], 255]);
        }
        out
    }

    fn decode_canvas_frames(bytes: &[u8]) -> Vec<(u16, u16, u16, u16, u16, Vec<u8>)> {
        let mut opts = DecodeOptions::new();
        opts.set_color_output(gif::ColorOutput::RGBA);
        let mut decoder = opts.read_info(bytes).unwrap();
        let w = decoder.width() as usize;
        let h = decoder.height() as usize;
        let mut canvas = vec![0u8; w * h * 4];
        let mut out = Vec::new();

        while let Some(frame) = decoder.read_next_frame().unwrap() {
            let left = frame.left as usize;
            let top = frame.top as usize;
            let fw = frame.width as usize;
            let fh = frame.height as usize;

            for y in 0..fh {
                for x in 0..fw {
                    let src = (y * fw + x) * 4;
                    if frame.buffer[src + 3] == 0 {
                        continue;
                    }
                    let dst = ((top + y) * w + (left + x)) * 4;
                    canvas[dst..dst + 4].copy_from_slice(&frame.buffer[src..src + 4]);
                }
            }

            out.push((
                frame.delay,
                frame.left,
                frame.top,
                frame.width,
                frame.height,
                canvas.clone(),
            ));
        }

        out
    }

    #[test]
    fn encodes_full_color_transitions_without_loss() {
        let mut stream = GifStream::new(32, 16, 128).unwrap();
        stream
            .write_frame(&solid_rgba(32, 16, [12, 34, 240]), 13)
            .unwrap();
        stream
            .write_frame(&solid_rgba(32, 16, [250, 210, 15]), 13)
            .unwrap();
        let bytes = stream.finish().unwrap();

        assert_eq!(&bytes[..6], b"GIF89a");
        assert_eq!(*bytes.last().unwrap(), 0x3b);

        let frames = decode_canvas_frames(&bytes);
        assert_eq!(frames.len(), 2);
        assert_eq!((frames[0].0, frames[0].3, frames[0].4), (13, 32, 16));
        assert_eq!((frames[1].0, frames[1].3, frames[1].4), (13, 32, 16));

        for px in frames[0].5.chunks_exact(4) {
            assert_eq!(px, &[12, 34, 240, 255]);
        }
        for px in frames[1].5.chunks_exact(4) {
            assert_eq!(px, &[250, 210, 15, 255]);
        }
    }

    #[test]
    fn crops_dirty_rect_and_preserves_static_background() {
        let mut stream = GifStream::new(40, 30, 128).unwrap();
        let base = solid_rgba(40, 30, [20, 40, 60]);
        let mut moved = base.clone();

        for y in 10..15 {
            for x in 12..18 {
                let off = (y * 40 + x) * 4;
                moved[off..off + 4].copy_from_slice(&[240, 20, 30, 255]);
            }
        }

        stream.write_frame(&base, 10).unwrap();
        stream.write_frame(&moved, 10).unwrap();
        stream.write_frame(&moved, 10).unwrap();
        let bytes = stream.finish().unwrap();

        let frames = decode_canvas_frames(&bytes);
        assert_eq!(frames.len(), 3);
        // Frame 1 cropped strictly to changed 6×5 rectangle at (12, 10)
        assert_eq!(
            (frames[1].1, frames[1].2, frames[1].3, frames[1].4),
            (12, 10, 6, 5)
        );
        // Frame 2 identical -> 1×1 transparent keep frame
        assert_eq!((frames[2].3, frames[2].4), (1, 1));
        assert_eq!(frames[1].5, moved);
        assert_eq!(frames[2].5, moved);
    }

    #[test]
    fn rejects_invalid_dimensions_and_buffer_lengths() {
        assert!(GifStream::new(0, 16, 128).is_err());
        assert!(GifStream::new(481, 16, 128).is_err());

        let mut stream = GifStream::new(16, 16, 128).unwrap();
        assert!(stream.write_frame(&[0u8; 10], 10).is_err());
    }

    #[test]
    fn quantizes_smooth_gradients_with_high_fidelity() {
        let w = 64usize;
        let h = 48usize;
        let mut f0 = Vec::with_capacity(w * h * 4);
        let mut f1 = Vec::with_capacity(w * h * 4);

        for y in 0..h {
            for x in 0..w {
                let r = ((x * 255) / (w - 1)) as u8;
                let g = ((y * 255) / (h - 1)) as u8;
                let b = (((x + y) * 255) / (w + h - 2)) as u8;
                f0.extend_from_slice(&[r, g, b, 255]);
                f1.extend_from_slice(&[r.saturating_add(10), g, b.saturating_sub(10), 255]);
            }
        }

        let mut stream = GifStream::new(w as u16, h as u16, 128).unwrap();
        stream.write_frame(&f0, 10).unwrap();
        stream.write_frame(&f1, 10).unwrap();
        let bytes = stream.finish().unwrap();

        let decoded = decode_canvas_frames(&bytes);
        assert_eq!(decoded.len(), 2);

        let mut mse = 0.0f64;
        for (orig, dec) in f0.chunks_exact(4).zip(decoded[0].5.chunks_exact(4)) {
            let dr = orig[0] as f64 - dec[0] as f64;
            let dg = orig[1] as f64 - dec[1] as f64;
            let db = orig[2] as f64 - dec[2] as f64;
            mse += (dr * dr + dg * dg + db * db) / 3.0;
        }
        mse /= (w * h) as f64;
        let psnr = 10.0 * ((255.0 * 255.0) / mse).log10();
        assert!(psnr > 31.0, "expected PSNR > 31 dB, got {psnr:.2} dB");
    }
}
