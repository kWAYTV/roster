//! Turn a picture into the square JPEG Steam takes as an avatar.

use std::io::Cursor;

use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, DynamicImage};

const SIZE: u32 = 512;
const QUALITY: u8 = 90;
const BOUNDARY: &str = "----RosterAvatarBoundary7f3a9c";

pub struct Avatar {
    jpeg: Vec<u8>,
}

impl Avatar {
    /// Crop the middle square and scale it to 512 pixels.
    pub fn load(path: &str) -> Result<Self, String> {
        let picture =
            image::open(path.trim()).map_err(|_| "Roster can't read that picture.".to_string())?;
        Self::from_image(&picture)
    }

    fn from_image(picture: &DynamicImage) -> Result<Self, String> {
        let side = picture.width().min(picture.height());
        if side == 0 {
            return Err("The picture is empty.".into());
        }
        let x = (picture.width() - side) / 2;
        let y = (picture.height() - side) / 2;
        let square = picture
            .crop_imm(x, y, side, side)
            .resize_exact(SIZE, SIZE, FilterType::Lanczos3)
            .to_rgb8();
        let mut jpeg = Vec::new();
        JpegEncoder::new_with_quality(Cursor::new(&mut jpeg), QUALITY)
            .encode_image(&square)
            .map_err(|e| e.to_string())?;
        Ok(Self { jpeg })
    }

    /// The upload form: the picture plus `fields`.
    pub fn multipart(&self, fields: &[(&str, &str)]) -> (String, Vec<u8>) {
        let mut body = Vec::with_capacity(self.jpeg.len() + 1024);
        body.extend_from_slice(
            format!(
                "--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"avatar\"; filename=\"avatar.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n"
            )
            .as_bytes(),
        );
        body.extend_from_slice(&self.jpeg);
        body.extend_from_slice(b"\r\n");
        for (name, value) in fields {
            body.extend_from_slice(
                format!("--{BOUNDARY}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n")
                    .as_bytes(),
            );
        }
        body.extend_from_slice(format!("--{BOUNDARY}--\r\n").as_bytes());
        (format!("multipart/form-data; boundary={BOUNDARY}"), body)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::RgbImage;

    #[test]
    fn makes_a_square_jpeg_form() {
        let wide = DynamicImage::ImageRgb8(RgbImage::new(300, 100));
        let avatar = Avatar::from_image(&wide).unwrap();
        let decoded = image::load_from_memory(&avatar.jpeg).unwrap();
        assert_eq!((decoded.width(), decoded.height()), (SIZE, SIZE));
        let (kind, body) = avatar.multipart(&[("type", "player_avatar_image")]);
        assert!(kind.ends_with(BOUNDARY));
        let text = String::from_utf8_lossy(&body);
        assert!(text.contains("name=\"type\"\r\n\r\nplayer_avatar_image\r\n"));
        assert!(text.ends_with(&format!("--{BOUNDARY}--\r\n")));
    }
}
