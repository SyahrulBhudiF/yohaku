use soa_rs::{Soa, Soars};

pub(crate) const MAX_SAMPLES: usize = 2048;
pub(crate) const MIN_LOW: u32 = 8;
pub(crate) const MAX_LOW: u32 = 40;
pub(crate) const TIGHT_RANGE: u32 = 24;
pub(crate) const CHROMA_TOLERANCE: i32 = 16;
pub(crate) const SHADOW_RANGE: u32 = 96;

const BIN_SHIFT: u8 = 4;
const BIN_MASK: u8 = (1 << BIN_SHIFT) - 1;
const BIN_COUNT: usize = 1 << 12;
const NOISE_RADIUS: u32 = 16;
const NOISE_RADIUS_SQ: u32 = NOISE_RADIUS * NOISE_RADIUS;

#[derive(Clone, Copy)]
pub(crate) struct Rgb {
    pub(crate) r: u8,
    pub(crate) g: u8,
    pub(crate) b: u8,
}

#[derive(Clone, Copy)]
pub(crate) struct Background {
    pub(crate) color: Rgb,
    tight_sq: i32,
    max_sq: i32,
    norm: u64,
    shadow_norm: u64,
    chroma_norm: u64,
}

impl Background {
    fn new(color: Rgb, low: u32) -> Self {
        let red = color.r as i32;
        let green = color.g as i32;
        let blue = color.b as i32;
        let tight = (low + TIGHT_RANGE) as i32;
        let shadow = (low + SHADOW_RANGE) as i32;
        let shadow_sq = shadow * shadow;
        let chroma_sq = CHROMA_TOLERANCE * CHROMA_TOLERANCE;
        let norm = (red * red + green * green + blue * blue) as u64;

        Self {
            color,
            tight_sq: tight * tight,
            max_sq: shadow_sq + chroma_sq,
            norm,
            shadow_norm: (shadow_sq as u64) * norm,
            chroma_norm: (chroma_sq as u64) * norm,
        }
    }

    /// A pixel matches the background when it is close to the sampled colour,
    /// or when it is a neutral shadow along the background colour ray (darker
    /// or lighter, but with the same hue). The chroma guard keeps light
    /// foreground colours near the background from being keyed out.
    #[inline]
    pub(crate) fn matches(&self, data: &[u8], index: usize) -> bool {
        let color = self.color;
        let dr = data[index] as i32 - color.r as i32;
        let dg = data[index + 1] as i32 - color.g as i32;
        let db = data[index + 2] as i32 - color.b as i32;
        let dist_sq = dr * dr + dg * dg + db * db;

        if dist_sq <= self.tight_sq {
            return true;
        }

        if self.norm == 0 || dist_sq > self.max_sq {
            return false;
        }

        // Decompose d = p - b into components parallel and perpendicular to b.
        // |d_parallel|^2 = (d . b)^2 / |b|^2 and |d_perp|^2 = |d|^2 - |d_parallel|^2.
        let proj = (dr * color.r as i32 + dg * color.g as i32 + db * color.b as i32) as i64;
        let proj_sq = (proj * proj) as u64;

        proj_sq <= self.shadow_norm && (dist_sq as u64) * self.norm - proj_sq <= self.chroma_norm
    }
}

#[derive(Soars, Clone, Copy)]
struct Sample {
    r: u8,
    g: u8,
    b: u8,
}

#[inline]
fn bin(r: u8, g: u8, b: u8) -> usize {
    (((r >> BIN_SHIFT) as usize) << 8)
        | (((g >> BIN_SHIFT) as usize) << 4)
        | ((b >> BIN_SHIFT) as usize)
}

fn median_bucket(histogram: &[u32; 16], count: u32) -> u8 {
    let target = count / 2;
    let mut seen = 0u32;

    for (value, frequency) in histogram.iter().enumerate() {
        seen += *frequency;

        if seen > target {
            return value as u8;
        }
    }

    BIN_MASK
}

fn percentile_90(histogram: &[u32], count: u32) -> u32 {
    let target = (count - 1) * 9 / 10;
    let mut seen = 0u32;

    for (distance, frequency) in histogram.iter().enumerate() {
        seen += *frequency;

        if seen > target {
            return distance as u32;
        }
    }

    (histogram.len() - 1) as u32
}

#[inline]
fn squared_distance(r: u8, g: u8, b: u8, color: Rgb) -> u32 {
    let red = r as i32 - color.r as i32;
    let green = g as i32 - color.g as i32;
    let blue = b as i32 - color.b as i32;

    (red * red + green * green + blue * blue) as u32
}

pub(crate) fn sample_background(data: &[u8], width: usize, height: usize) -> Background {
    let perimeter = 2 * width + 2 * height.saturating_sub(2);
    let step = (perimeter / MAX_SAMPLES).max(1);
    let mut samples: Soa<Sample> = Soa::with_capacity(perimeter / step + 4);
    let mut bins = vec![0u32; BIN_COUNT];
    let mut mode = 0usize;
    let mut mode_count = 0u32;

    let mut add = |x: usize, y: usize| {
        let index = (y * width + x) * 4;
        let r = data[index];
        let g = data[index + 1];
        let b = data[index + 2];
        let bucket = bin(r, g, b);
        let count = bins[bucket] + 1;

        bins[bucket] = count;

        if count > mode_count {
            mode = bucket;
            mode_count = count;
        }

        samples.push(Sample { r, g, b });
    };

    for x in (0..width).step_by(step) {
        add(x, 0);

        if height > 1 {
            add(x, height - 1);
        }
    }

    for y in (step..height.saturating_sub(step)).step_by(step) {
        add(0, y);

        if width > 1 {
            add(width - 1, y);
        }
    }

    if samples.is_empty() {
        return Background::new(
            Rgb {
                r: 255,
                g: 255,
                b: 255,
            },
            MIN_LOW,
        );
    }

    let mut reds = [0u32; 16];
    let mut greens = [0u32; 16];
    let mut blues = [0u32; 16];
    let mut inliers = 0u32;
    let r_slice = samples.r();
    let g_slice = samples.g();
    let b_slice = samples.b();

    for index in 0..samples.len() {
        let r = r_slice[index];
        let g = g_slice[index];
        let b = b_slice[index];

        if bin(r, g, b) == mode {
            reds[(r & BIN_MASK) as usize] += 1;
            greens[(g & BIN_MASK) as usize] += 1;
            blues[(b & BIN_MASK) as usize] += 1;
            inliers += 1;
        }
    }

    let color = Rgb {
        r: (((mode >> 8) as u8) << BIN_SHIFT) | median_bucket(&reds, inliers),
        g: ((((mode >> 4) & 0xF) as u8) << BIN_SHIFT) | median_bucket(&greens, inliers),
        b: (((mode & 0xF) as u8) << BIN_SHIFT) | median_bucket(&blues, inliers),
    };

    let mut distances = [0u32; (NOISE_RADIUS_SQ + 1) as usize];
    let mut noise_count = 0u32;

    for index in 0..samples.len() {
        let distance = squared_distance(r_slice[index], g_slice[index], b_slice[index], color);

        if distance <= NOISE_RADIUS_SQ {
            distances[distance as usize] += 1;
            noise_count += 1;
        }
    }

    if noise_count == 0 {
        return Background::new(color, MIN_LOW);
    }

    let p90 = percentile_90(&distances, noise_count);
    let low = ((p90 as f64).sqrt() * 1.5 + 4.0) as u32;

    Background::new(color, low.clamp(MIN_LOW, MAX_LOW))
}
