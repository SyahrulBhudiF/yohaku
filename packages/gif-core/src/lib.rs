mod encoder;
mod limits;
mod quantize;

#[cfg(target_arch = "wasm32")]
mod wasm;

pub use encoder::GifStream;
pub use limits::{DEFAULT_GIF_COLORS, MAX_GIF_COLORS, MAX_GIF_PIXELS, MAX_GIF_SIDE};
