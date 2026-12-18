use wasm_bindgen::prelude::*;

use crate::GifStream;

#[wasm_bindgen]
pub struct WasmGifEncoder {
    inner: GifStream,
}

#[wasm_bindgen]
impl WasmGifEncoder {
    #[wasm_bindgen(constructor)]
    pub fn new(width: u16, height: u16, max_colors: u16) -> Result<WasmGifEncoder, JsValue> {
        let inner = GifStream::new(width, height, max_colors)
            .map_err(|message| JsValue::from_str(&message))?;
        Ok(Self { inner })
    }

    pub fn write_frame(&mut self, rgba: &[u8], delay_cs: u16) -> Result<(), JsValue> {
        self.inner
            .write_frame(rgba, delay_cs)
            .map_err(|message| JsValue::from_str(&message))
    }

    pub fn finish(&mut self) -> Result<Vec<u8>, JsValue> {
        self.inner
            .finish()
            .map_err(|message| JsValue::from_str(&message))
    }
}
