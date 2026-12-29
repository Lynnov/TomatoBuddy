pub const CURSOR_SIZES: [i32; 2] = [56, 80];

// Use the same screen units for all inputs, including negative monitor origins.
pub fn place_axis(pointer: i32, origin: i32, span: i32, size: i32, gap: i32) -> i32 {
    let limit = origin + (span - size).max(0);
    if pointer + gap <= limit {
        pointer + gap
    } else {
        (pointer - size - gap).max(origin)
    }
}

#[cfg(test)]
mod tests {
    use super::{place_axis, CURSOR_SIZES};

    #[test]
    fn leaves_click_point_clear_and_flips_before_the_edge() {
        assert_eq!(place_axis(400, 0, 1920, 56, 14), 414);
        assert_eq!(place_axis(1919, 0, 1920, 56, 14), 1849);
        assert_eq!(place_axis(1079, 0, 1080, 84, 21), 974);
    }

    #[test]
    fn all_sizes_clear_the_pointer_and_stay_on_screen() {
        for side in CURSOR_SIZES {
            for dpi in [1.0, 1.25, 1.5, 2.0] {
                let size = (side as f64 * dpi).round() as i32;
                let gap = (14.0_f64 * dpi).round() as i32;
                for origin in [-1440, 0, 1920] {
                    for pointer in origin..origin + 1440 {
                        let p = place_axis(pointer, origin, 1440, size, gap);
                        assert!(p >= origin && p + size <= origin + 1440);
                        assert!(p >= pointer + gap || p + size + gap <= pointer);
                    }
                }
            }
        }
    }

    #[test]
    fn stays_inside_negative_coordinates_and_tiny_screens() {
        assert_eq!(place_axis(-1, -1920, 1920, 56, 14), -71);
        assert_eq!(place_axis(-1919, -1920, 1920, 56, 14), -1905);
        assert_eq!(place_axis(14, 0, 35, 56, 14), 0);
    }
}
