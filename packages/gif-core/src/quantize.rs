//! Xiaolin Wu's 3D histogram variance-minimizing color quantizer.
//!
//! Accumulates exact 8-bit RGB sums inside a 32×32×32 RGB555 histogram, splits
//! boxes to minimize total squared error, and writes a flat 32 KB lookup table
//! for O(1) pixel mapping.

const SIDE: usize = 33;
const HIST_LEN: usize = SIDE * SIDE * SIDE;
const LUT_LEN: usize = 32 * 32 * 32;

#[derive(Clone, Copy, Default)]
struct Box3 {
    r0: usize,
    r1: usize,
    g0: usize,
    g1: usize,
    b0: usize,
    b1: usize,
    vol: usize,
}

#[derive(Clone, Copy)]
enum Axis {
    Red,
    Green,
    Blue,
}

#[inline]
const fn idx33(r: usize, g: usize, b: usize) -> usize {
    (r * SIDE + g) * SIDE + b
}

#[inline]
pub const fn rgb555_key(r: u8, g: u8, b: u8) -> usize {
    (((r as usize) >> 3) << 10) | (((g as usize) >> 3) << 5) | ((b as usize) >> 3)
}

pub struct WuQuantizer {
    wt: Vec<i64>,
    mr: Vec<i64>,
    mg: Vec<i64>,
    mb: Vec<i64>,
    m2: Vec<f64>,
    lut: Vec<u8>,
}

impl WuQuantizer {
    pub fn new() -> Self {
        Self {
            wt: vec![0; HIST_LEN],
            mr: vec![0; HIST_LEN],
            mg: vec![0; HIST_LEN],
            mb: vec![0; HIST_LEN],
            m2: vec![0.0; HIST_LEN],
            lut: vec![0; LUT_LEN],
        }
    }

    pub fn clear_histogram(&mut self) {
        self.wt.fill(0);
        self.mr.fill(0);
        self.mg.fill(0);
        self.mb.fill(0);
        self.m2.fill(0.0);
    }

    #[inline]
    pub fn add_rgb(&mut self, r: u8, g: u8, b: u8) {
        let ir = ((r as usize) >> 3) + 1;
        let ig = ((g as usize) >> 3) + 1;
        let ib = ((b as usize) >> 3) + 1;
        let index = idx33(ir, ig, ib);
        let ri = r as i64;
        let gi = g as i64;
        let bi = b as i64;

        self.wt[index] += 1;
        self.mr[index] += ri;
        self.mg[index] += gi;
        self.mb[index] += bi;
        self.m2[index] += (ri * ri + gi * gi + bi * bi) as f64;
    }

    #[inline]
    pub fn lookup(&self, r: u8, g: u8, b: u8) -> u8 {
        self.lut[rgb555_key(r, g, b)]
    }

    /// Computes up to `max_colors` palette entries (flat RGB bytes) and fills
    /// the RGB555 lookup table for every occupied bin.
    pub fn build_palette(&mut self, max_colors: usize, palette_rgb: &mut Vec<u8>) -> usize {
        palette_rgb.clear();
        self.build_moments();

        let target = max_colors.clamp(1, 256);
        let mut cubes = [Box3::default(); 256];
        let mut vv = [0.0f64; 256];

        cubes[0] = Box3 {
            r0: 0,
            r1: 32,
            g0: 0,
            g1: 32,
            b0: 0,
            b1: 32,
            vol: 0,
        };

        if Self::vol_i64(&cubes[0], &self.wt) == 0 {
            palette_rgb.extend_from_slice(&[0, 0, 0]);
            self.lut.fill(0);
            return 1;
        }

        let mut next = 0usize;
        let mut count = 1usize;

        while count < target {
            let mut left = cubes[next];
            let mut right = Box3::default();

            if self.cut(&mut left, &mut right) {
                cubes[next] = left;
                cubes[count] = right;
                vv[next] = if left.vol > 1 {
                    self.variance(&left)
                } else {
                    0.0
                };
                vv[count] = if right.vol > 1 {
                    self.variance(&right)
                } else {
                    0.0
                };
                count += 1;
            } else {
                vv[next] = 0.0;
            }

            next = 0;
            let mut best = vv[0];
            for (k, &v) in vv.iter().enumerate().take(count).skip(1) {
                if v > best {
                    best = v;
                    next = k;
                }
            }

            if best <= 0.0 {
                break;
            }
        }

        let mut palette_count = 0usize;

        for cube in cubes.iter().take(count) {
            let weight = Self::vol_i64(cube, &self.wt);
            if weight <= 0 {
                continue;
            }

            let half = weight / 2;
            let r = ((Self::vol_i64(cube, &self.mr) + half) / weight).clamp(0, 255) as u8;
            let g = ((Self::vol_i64(cube, &self.mg) + half) / weight).clamp(0, 255) as u8;
            let b = ((Self::vol_i64(cube, &self.mb) + half) / weight).clamp(0, 255) as u8;

            palette_rgb.push(r);
            palette_rgb.push(g);
            palette_rgb.push(b);

            let tag = palette_count as u8;
            for ir in (cube.r0 + 1)..=cube.r1 {
                let r_shift = (ir - 1) << 10;
                for ig in (cube.g0 + 1)..=cube.g1 {
                    let rg_shift = r_shift | ((ig - 1) << 5);
                    for ib in (cube.b0 + 1)..=cube.b1 {
                        self.lut[rg_shift | (ib - 1)] = tag;
                    }
                }
            }

            palette_count += 1;
        }

        if palette_count == 0 {
            palette_rgb.extend_from_slice(&[0, 0, 0]);
            self.lut.fill(0);
            return 1;
        }

        palette_count
    }

    fn build_moments(&mut self) {
        let mut area_wt = [0i64; SIDE];
        let mut area_r = [0i64; SIDE];
        let mut area_g = [0i64; SIDE];
        let mut area_b = [0i64; SIDE];
        let mut area_2 = [0.0f64; SIDE];

        for r in 1..SIDE {
            area_wt.fill(0);
            area_r.fill(0);
            area_g.fill(0);
            area_b.fill(0);
            area_2.fill(0.0);

            for g in 1..SIDE {
                let mut line_wt = 0i64;
                let mut line_r = 0i64;
                let mut line_g = 0i64;
                let mut line_b = 0i64;
                let mut line_2 = 0.0f64;

                for b in 1..SIDE {
                    let cur = idx33(r, g, b);
                    let prev_r = idx33(r - 1, g, b);

                    line_wt += self.wt[cur];
                    line_r += self.mr[cur];
                    line_g += self.mg[cur];
                    line_b += self.mb[cur];
                    line_2 += self.m2[cur];

                    area_wt[b] += line_wt;
                    area_r[b] += line_r;
                    area_g[b] += line_g;
                    area_b[b] += line_b;
                    area_2[b] += line_2;

                    self.wt[cur] = self.wt[prev_r] + area_wt[b];
                    self.mr[cur] = self.mr[prev_r] + area_r[b];
                    self.mg[cur] = self.mg[prev_r] + area_g[b];
                    self.mb[cur] = self.mb[prev_r] + area_b[b];
                    self.m2[cur] = self.m2[prev_r] + area_2[b];
                }
            }
        }
    }

    #[inline]
    fn vol_i64(c: &Box3, t: &[i64]) -> i64 {
        t[idx33(c.r1, c.g1, c.b1)] - t[idx33(c.r1, c.g1, c.b0)] - t[idx33(c.r1, c.g0, c.b1)]
            + t[idx33(c.r1, c.g0, c.b0)]
            - t[idx33(c.r0, c.g1, c.b1)]
            + t[idx33(c.r0, c.g1, c.b0)]
            + t[idx33(c.r0, c.g0, c.b1)]
            - t[idx33(c.r0, c.g0, c.b0)]
    }

    #[inline]
    fn vol_f64(c: &Box3, t: &[f64]) -> f64 {
        t[idx33(c.r1, c.g1, c.b1)] - t[idx33(c.r1, c.g1, c.b0)] - t[idx33(c.r1, c.g0, c.b1)]
            + t[idx33(c.r1, c.g0, c.b0)]
            - t[idx33(c.r0, c.g1, c.b1)]
            + t[idx33(c.r0, c.g1, c.b0)]
            + t[idx33(c.r0, c.g0, c.b1)]
            - t[idx33(c.r0, c.g0, c.b0)]
    }

    #[inline]
    fn bottom_i64(c: &Box3, axis: Axis, t: &[i64]) -> i64 {
        match axis {
            Axis::Red => {
                -t[idx33(c.r0, c.g1, c.b1)]
                    + t[idx33(c.r0, c.g1, c.b0)]
                    + t[idx33(c.r0, c.g0, c.b1)]
                    - t[idx33(c.r0, c.g0, c.b0)]
            }
            Axis::Green => {
                -t[idx33(c.r1, c.g0, c.b1)]
                    + t[idx33(c.r1, c.g0, c.b0)]
                    + t[idx33(c.r0, c.g0, c.b1)]
                    - t[idx33(c.r0, c.g0, c.b0)]
            }
            Axis::Blue => {
                -t[idx33(c.r1, c.g1, c.b0)]
                    + t[idx33(c.r1, c.g0, c.b0)]
                    + t[idx33(c.r0, c.g1, c.b0)]
                    - t[idx33(c.r0, c.g0, c.b0)]
            }
        }
    }

    #[inline]
    fn top_i64(c: &Box3, axis: Axis, pos: usize, t: &[i64]) -> i64 {
        match axis {
            Axis::Red => {
                t[idx33(pos, c.g1, c.b1)] - t[idx33(pos, c.g1, c.b0)] - t[idx33(pos, c.g0, c.b1)]
                    + t[idx33(pos, c.g0, c.b0)]
            }
            Axis::Green => {
                t[idx33(c.r1, pos, c.b1)] - t[idx33(c.r1, pos, c.b0)] - t[idx33(c.r0, pos, c.b1)]
                    + t[idx33(c.r0, pos, c.b0)]
            }
            Axis::Blue => {
                t[idx33(c.r1, c.g1, pos)] - t[idx33(c.r1, c.g0, pos)] - t[idx33(c.r0, c.g1, pos)]
                    + t[idx33(c.r0, c.g0, pos)]
            }
        }
    }

    fn variance(&self, cube: &Box3) -> f64 {
        let w = Self::vol_i64(cube, &self.wt) as f64;
        if w <= 0.0 {
            return 0.0;
        }
        let dr = Self::vol_i64(cube, &self.mr) as f64;
        let dg = Self::vol_i64(cube, &self.mg) as f64;
        let db = Self::vol_i64(cube, &self.mb) as f64;
        let xx = Self::vol_f64(cube, &self.m2);

        (xx - (dr * dr + dg * dg + db * db) / w).max(0.0)
    }

    #[allow(clippy::too_many_arguments)]
    fn maximize(
        &self,
        cube: &Box3,
        axis: Axis,
        first: usize,
        last: usize,
        whole_r: i64,
        whole_g: i64,
        whole_b: i64,
        whole_w: i64,
    ) -> (f64, Option<usize>) {
        let base_r = Self::bottom_i64(cube, axis, &self.mr);
        let base_g = Self::bottom_i64(cube, axis, &self.mg);
        let base_b = Self::bottom_i64(cube, axis, &self.mb);
        let base_w = Self::bottom_i64(cube, axis, &self.wt);

        let mut max_score = 0.0f64;
        let mut cut = None;

        for pos in first..last {
            let half_w = base_w + Self::top_i64(cube, axis, pos, &self.wt);
            if half_w == 0 {
                continue;
            }
            let rest_w = whole_w - half_w;
            if rest_w == 0 {
                break;
            }

            let half_r = base_r + Self::top_i64(cube, axis, pos, &self.mr);
            let half_g = base_g + Self::top_i64(cube, axis, pos, &self.mg);
            let half_b = base_b + Self::top_i64(cube, axis, pos, &self.mb);

            let rest_r = whole_r - half_r;
            let rest_g = whole_g - half_g;
            let rest_b = whole_b - half_b;

            let score =
                ((half_r as f64).powi(2) + (half_g as f64).powi(2) + (half_b as f64).powi(2))
                    / (half_w as f64)
                    + ((rest_r as f64).powi(2) + (rest_g as f64).powi(2) + (rest_b as f64).powi(2))
                        / (rest_w as f64);

            if score > max_score {
                max_score = score;
                cut = Some(pos);
            }
        }

        (max_score, cut)
    }

    fn cut(&self, set1: &mut Box3, set2: &mut Box3) -> bool {
        let whole_r = Self::vol_i64(set1, &self.mr);
        let whole_g = Self::vol_i64(set1, &self.mg);
        let whole_b = Self::vol_i64(set1, &self.mb);
        let whole_w = Self::vol_i64(set1, &self.wt);

        let (max_r, cut_r) = self.maximize(
            set1,
            Axis::Red,
            set1.r0 + 1,
            set1.r1,
            whole_r,
            whole_g,
            whole_b,
            whole_w,
        );
        let (max_g, cut_g) = self.maximize(
            set1,
            Axis::Green,
            set1.g0 + 1,
            set1.g1,
            whole_r,
            whole_g,
            whole_b,
            whole_w,
        );
        let (max_b, cut_b) = self.maximize(
            set1,
            Axis::Blue,
            set1.b0 + 1,
            set1.b1,
            whole_r,
            whole_g,
            whole_b,
            whole_w,
        );

        let (axis, cut_pos) = if max_r >= max_g && max_r >= max_b {
            match cut_r {
                Some(pos) => (Axis::Red, pos),
                None => return false,
            }
        } else if max_g >= max_r && max_g >= max_b {
            match cut_g {
                Some(pos) => (Axis::Green, pos),
                None => return false,
            }
        } else {
            match cut_b {
                Some(pos) => (Axis::Blue, pos),
                None => return false,
            }
        };

        set2.r1 = set1.r1;
        set2.g1 = set1.g1;
        set2.b1 = set1.b1;

        match axis {
            Axis::Red => {
                set2.r0 = cut_pos;
                set1.r1 = cut_pos;
                set2.g0 = set1.g0;
                set2.b0 = set1.b0;
            }
            Axis::Green => {
                set2.g0 = cut_pos;
                set1.g1 = cut_pos;
                set2.r0 = set1.r0;
                set2.b0 = set1.b0;
            }
            Axis::Blue => {
                set2.b0 = cut_pos;
                set1.b1 = cut_pos;
                set2.r0 = set1.r0;
                set2.g0 = set1.g0;
            }
        }

        set1.vol = (set1.r1 - set1.r0) * (set1.g1 - set1.g0) * (set1.b1 - set1.b0);
        set2.vol = (set2.r1 - set2.r0) * (set2.g1 - set2.g0) * (set2.b1 - set2.b0);
        true
    }
}
