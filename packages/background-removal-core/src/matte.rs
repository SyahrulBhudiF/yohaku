use crate::color::{sample_background, Background};

const UNVISITED: u8 = 0;
const BACKGROUND: u8 = 1;
const FOREGROUND: u8 = 2;

// Exact 3x3 box-blur values for k foreground pixels in {0..=9}: (k * 255) / 9.
const MATTE_LUT: [u8; 10] = [0, 28, 56, 85, 113, 141, 170, 198, 226, 255];

#[derive(Clone, Copy)]
struct Span {
    y: usize,
    left: usize,
    right: usize,
}

#[inline]
fn scan_row(
    data: &[u8],
    mask: &mut [u8],
    stack: &mut Vec<Span>,
    width: usize,
    y: usize,
    start: usize,
    end: usize,
    background: Background,
) {
    let row = y * width;
    let mut x = start;

    while x < end {
        let index = row + x;

        if mask[index] != UNVISITED {
            x += 1;
            continue;
        }

        if !background.matches(data, index * 4) {
            mask[index] = FOREGROUND;
            x += 1;
            continue;
        }

        let mut left = x;

        while left > 0 {
            let prev = row + left - 1;

            if mask[prev] != UNVISITED {
                break;
            }

            if !background.matches(data, prev * 4) {
                mask[prev] = FOREGROUND;
                break;
            }

            left -= 1;
        }

        let mut right = x + 1;

        while right < width {
            let next = row + right;

            if mask[next] != UNVISITED {
                break;
            }

            if !background.matches(data, next * 4) {
                mask[next] = FOREGROUND;
                break;
            }

            right += 1;
        }

        mask[row + left..row + right].fill(BACKGROUND);
        stack.push(Span { y, left, right });
        x = right;
    }
}

#[inline]
fn despill(value: u8, background: u8, alpha: f32) -> u8 {
    let inverse = 1.0 - alpha;
    let corrected = (value as f32 - inverse * background as f32) / alpha;

    corrected.clamp(0.0, 255.0) as u8
}

/// Removes a uniform border-coloured background and returns a new RGBA buffer.
/// Pixels connected to the dominant border colour, or to neutral shadows along
/// that colour, become transparent; a one-pixel box blur feathers the matte and
/// edge pixels are de-spilled against the sampled colour.
pub fn remove_background(data: &[u8], width: u32, height: u32) -> Vec<u8> {
    let width = width as usize;
    let height = height as usize;

    if width == 0 || height == 0 {
        return Vec::new();
    }

    let Some(pixels) = width.checked_mul(height) else {
        return Vec::new();
    };
    let Some(expected) = pixels.checked_mul(4) else {
        return Vec::new();
    };

    if data.len() < expected {
        return Vec::new();
    }

    let background = sample_background(data, width, height);
    let mut mask = vec![UNVISITED; pixels];
    let mut stack = Vec::with_capacity(height.max(64));

    scan_row(data, &mut mask, &mut stack, width, 0, 0, width, background);

    if height > 1 {
        scan_row(
            data,
            &mut mask,
            &mut stack,
            width,
            height - 1,
            0,
            width,
            background,
        );
    }

    for y in 1..height.saturating_sub(1) {
        scan_row(data, &mut mask, &mut stack, width, y, 0, 1, background);

        if width > 1 {
            scan_row(
                data,
                &mut mask,
                &mut stack,
                width,
                y,
                width - 1,
                width,
                background,
            );
        }
    }

    if stack.is_empty() {
        return Vec::new();
    }

    while let Some(span) = stack.pop() {
        if span.y > 0 {
            scan_row(
                data,
                &mut mask,
                &mut stack,
                width,
                span.y - 1,
                span.left,
                span.right,
                background,
            );
        }

        if span.y + 1 < height {
            scan_row(
                data,
                &mut mask,
                &mut stack,
                width,
                span.y + 1,
                span.left,
                span.right,
                background,
            );
        }
    }

    let mut output = data[..expected].to_vec();
    let right_init = 1.min(width - 1);

    for y in 0..height {
        let top_row = y.saturating_sub(1) * width;
        let mid_row = y * width;
        let bot_row = (y + 1).min(height - 1) * width;
        let top = &mask[top_row..top_row + width];
        let mid = &mask[mid_row..mid_row + width];
        let bot = &mask[bot_row..bot_row + width];
        let src_row = &data[mid_row * 4..(mid_row + width) * 4];
        let out_row = &mut output[mid_row * 4..(mid_row + width) * 4];

        let col = |x: usize| -> u8 {
            u8::from(top[x] != BACKGROUND)
                + u8::from(mid[x] != BACKGROUND)
                + u8::from(bot[x] != BACKGROUND)
        };

        let mut left_col = col(0);
        let mut mid_col = left_col;
        let mut right_col = col(right_init);

        for x in 0..width {
            let count = (left_col + mid_col + right_col) as usize;

            if count == 0 {
                out_row[x * 4 + 3] = 0;
            } else if count < 9 {
                let base = x * 4;
                let matte = MATTE_LUT[count] as u32;
                let original_alpha = src_row[base + 3] as u32;

                out_row[base + 3] = ((matte * original_alpha + 127) / 255) as u8;

                let normalized = matte as f32 / 255.0;

                out_row[base] = despill(src_row[base], background.color.r, normalized);
                out_row[base + 1] = despill(src_row[base + 1], background.color.g, normalized);
                out_row[base + 2] = despill(src_row[base + 2], background.color.b, normalized);
            }

            left_col = mid_col;
            mid_col = right_col;
            right_col = if x + 2 < width { col(x + 2) } else { mid_col };
        }
    }

    output
}

#[cfg(test)]
mod tests {
    use super::remove_background;

    fn rgba(width: usize, height: usize, colour: [u8; 3], centre: [u8; 3]) -> Vec<u8> {
        let mut data = Vec::with_capacity(width * height * 4);

        for y in 0..height {
            for x in 0..width {
                let inside =
                    x >= width / 3 && x < width * 2 / 3 && y >= height / 3 && y < height * 2 / 3;
                let pixel = if inside { centre } else { colour };

                data.extend_from_slice(&[pixel[0], pixel[1], pixel[2], 255]);
            }
        }

        data
    }

    fn fill(data: &mut [u8], width: usize, x: usize, y: usize, colour: [u8; 3]) {
        let index = (y * width + x) * 4;

        data[index..index + 3].copy_from_slice(&colour);
    }

    #[test]
    fn removes_a_uniform_border_and_keeps_the_centre() {
        let width = 9;
        let height = 9;
        let data = rgba(width, height, [250, 250, 250], [20, 20, 20]);
        let output = remove_background(&data, width as u32, height as u32);

        assert_eq!(output.len(), data.len());
        assert_eq!(output[3], 0);
        assert_eq!(output[(4 * width + 4) * 4 + 3], 255);
    }

    #[test]
    fn preserves_the_original_alpha_channel() {
        let width = 7;
        let height = 7;
        let mut data = rgba(width, height, [245, 245, 245], [10, 10, 10]);
        let centre = (3 * width + 3) * 4;

        data[centre + 3] = 128;

        let output = remove_background(&data, width as u32, height as u32);

        assert!(output[centre + 3] > 0);
        assert!(output[centre + 3] < 255);
    }

    #[test]
    fn rejects_a_short_buffer() {
        assert!(remove_background(&[0; 8], 2, 2).is_empty());
    }

    #[test]
    fn handles_one_pixel_wide_and_tall_images() {
        let row = vec![255, 255, 255, 255, 20, 40, 60, 255, 255, 255, 255, 255];
        let out_row = remove_background(&row, 3, 1);

        assert_eq!(out_row.len(), row.len());
        assert_eq!(out_row[3], 85);
        assert_eq!(out_row[7], 85);
        assert_eq!(out_row[11], 85);

        let col = vec![255, 255, 255, 255, 20, 40, 60, 255, 255, 255, 255, 255];
        let out_col = remove_background(&col, 1, 3);

        assert_eq!(out_col.len(), col.len());
        assert_eq!(out_col[3], 85);
        assert_eq!(out_col[7], 85);
        assert_eq!(out_col[11], 85);
    }

    #[test]
    fn chooses_the_dominant_border_colour_when_the_subject_touches_the_border() {
        let width = 20;
        let height = 10;
        let shades = [[120, 20, 30], [90, 10, 20], [60, 5, 10]];
        let mut data = vec![255u8; width * height * 4];

        for y in 0..height {
            for x in 0..11 {
                fill(&mut data, width, x, y, shades[(x + y) % shades.len()]);
            }
        }

        let output = remove_background(&data, width as u32, height as u32);
        let alpha = |x: usize, y: usize| output[(y * width + x) * 4 + 3];

        assert_eq!(alpha(5, 5), 255);
        assert_eq!(alpha(15, 5), 0);
    }

    #[test]
    fn keeps_a_light_chromatic_subject_next_to_a_white_border() {
        let width = 20;
        let height = 20;
        let mut data = vec![255u8; width * height * 4];

        for y in 4..16 {
            for x in 0..8 {
                fill(&mut data, width, x, y, [245, 225, 195]);
            }
        }

        let output = remove_background(&data, width as u32, height as u32);
        let alpha = |x: usize, y: usize| output[(y * width + x) * 4 + 3];

        assert_eq!(alpha(4, 10), 255);
        assert_eq!(alpha(15, 10), 0);
    }

    #[test]
    fn removes_neutral_shadows_connected_to_the_background() {
        let width = 20;
        let height = 20;
        let mut data = vec![255u8; width * height * 4];

        for y in 4..16 {
            for x in 14..20 {
                fill(&mut data, width, x, y, [200, 200, 200]);
            }
        }

        for y in 4..16 {
            for x in 0..8 {
                fill(&mut data, width, x, y, [20, 40, 60]);
            }
        }

        let output = remove_background(&data, width as u32, height as u32);
        let alpha = |x: usize, y: usize| output[(y * width + x) * 4 + 3];

        assert_eq!(alpha(17, 10), 0);
        assert_eq!(alpha(3, 10), 255);
    }

    #[test]
    fn fills_winding_concavities_reaching_from_the_border() {
        // Thick C-shaped dark foreground with a narrow 1px corridor opening on the right
        // leading into an interior cavity that must be reached by the scanline fill.
        let width = 19;
        let height = 19;
        let mut data = vec![255u8; width * height * 4];

        for y in 2..17 {
            for x in 2..17 {
                let outer = y < 5 || y >= 14 || x < 5 || (x >= 14 && y != 9);

                if outer {
                    fill(&mut data, width, x, y, [20, 20, 20]);
                }
            }
        }

        let output = remove_background(&data, width as u32, height as u32);
        let alpha = |x: usize, y: usize| output[(y * width + x) * 4 + 3];

        assert_eq!(alpha(9, 9), 0);
        assert_eq!(alpha(3, 9), 255);
    }

    #[test]
    fn handles_pure_black_background_without_dividing_by_zero() {
        let width = 9;
        let height = 9;
        let data = rgba(width, height, [0, 0, 0], [220, 40, 40]);
        let output = remove_background(&data, width as u32, height as u32);
        let alpha = |x: usize, y: usize| output[(y * width + x) * 4 + 3];

        assert_eq!(alpha(0, 0), 0);
        assert_eq!(alpha(4, 4), 255);
    }

    #[test]
    fn handles_colored_studio_background_and_its_darker_shadow() {
        let width = 20;
        let height = 20;
        let mut data = vec![255u8; width * height * 4];

        for y in 0..height {
            for x in 0..width {
                fill(&mut data, width, x, y, [40, 120, 220]);
            }
        }

        // Darker shadow along the same blue ray (scale ~0.75)
        for y in 4..16 {
            for x in 13..20 {
                fill(&mut data, width, x, y, [30, 90, 165]);
            }
        }

        // Contrasting yellow subject
        for y in 4..16 {
            for x in 4..11 {
                fill(&mut data, width, x, y, [240, 210, 40]);
            }
        }

        let output = remove_background(&data, width as u32, height as u32);
        let alpha = |x: usize, y: usize| output[(y * width + x) * 4 + 3];

        assert_eq!(alpha(0, 0), 0);
        assert_eq!(alpha(16, 10), 0);
        assert_eq!(alpha(7, 10), 255);
    }
}
