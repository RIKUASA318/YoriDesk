// Coordinates are in a 24 x 24 view box. Rasterize at the target monitor's
// scale, without hinting small symbol-font glyphs to a single pixel.
use tiny_skia::{Color, LineCap, LineJoin, Paint, PathBuilder, Pixmap, Stroke, Transform};

fn rgb(color: u32) -> Color {
    Color::from_rgba8(color as u8, (color >> 8) as u8, (color >> 16) as u8, 255)
}

pub(super) fn icon(index: usize, size: u32, ink: u32, background: u32) -> Option<Pixmap> {
    let mut p = PathBuilder::new();
    match index {
        0 => {
            p.move_to(3., 10.);
            p.quad_to(3., 8.5, 4.5, 7.5);
            p.line_to(10.5, 3.);
            p.quad_to(12., 2., 13.5, 3.);
            p.line_to(19.5, 7.5);
            p.quad_to(21., 8.5, 21., 10.);
            p.line_to(21., 18.);
            p.quad_to(21., 21., 18., 21.);
            p.line_to(6., 21.);
            p.quad_to(3., 21., 3., 18.);
            p.close();
            p.move_to(9., 16.);
            p.line_to(15., 16.);
        }
        1 => {
            p.move_to(7., 10.);
            p.line_to(7., 7.);
            p.cubic_to(7., 0.5, 17., 0.5, 17., 7.);
            p.line_to(17., 10.);
            p.move_to(6., 10.);
            p.line_to(18., 10.);
            p.quad_to(21., 10., 21., 13.);
            p.line_to(21., 18.);
            p.quad_to(21., 21., 18., 21.);
            p.line_to(6., 21.);
            p.quad_to(3., 21., 3., 18.);
            p.line_to(3., 13.);
            p.quad_to(3., 10., 6., 10.);
            p.close();
            p.move_to(12., 14.);
            p.line_to(12., 17.);
        }
        2 => {
            p.push_circle(12., 12., 9.5);
            p.move_to(9., 9.);
            p.cubic_to(9.5, 5.5, 15., 5.7, 15., 9.3);
            p.cubic_to(15., 11.7, 12., 11.6, 12., 13.8);
            p.move_to(12., 17.);
            p.line_to(12., 17.25);
        }
        3 => {
            p.move_to(20., 9.);
            p.cubic_to(17., 0., 3., 1.5, 3., 12.);
            p.cubic_to(3., 22., 16.5, 24., 20., 15.);
            p.move_to(15., 9.);
            p.line_to(20.5, 9.);
            p.line_to(20.5, 3.5);
        }
        4 => {
            p.move_to(12., 2.);
            p.line_to(12., 11.);
            p.move_to(6.7, 5.);
            p.cubic_to(-0.5, 10., 3., 21., 12., 21.);
            p.cubic_to(21., 21., 24.5, 10., 17.3, 5.);
        }
        _ => return None,
    }
    let mut canvas = Pixmap::new(size, size)?;
    canvas.fill(rgb(background));
    let mut paint = Paint::default();
    paint.set_color(rgb(ink));
    let stroke = Stroke {
        width: 2.05,
        line_cap: LineCap::Round,
        line_join: LineJoin::Round,
        ..Stroke::default()
    };
    let scale = size as f32 / 24.;
    canvas.stroke_path(&p.finish()?, &paint, &stroke, Transform::from_scale(scale, scale), None);
    // BITMAPINFO with BI_RGB expects BGRA.
    for pixel in canvas.data_mut().chunks_exact_mut(4) {
        pixel.swap(0, 2);
    }
    Some(canvas)
}
