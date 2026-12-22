// Stereo vocal estimate for installations without a separation model.
// Only use this for the validated 44.1 kHz PCM16 Studio format. Local and
// deterministic, but centred lead instruments can leak into the vocal track.
const N: usize = 2048;
const HOP: usize = N / 2;
type Bin = [f32; 2];

fn transform(data: &mut [Bin], roots: &[Bin], inverse: bool) {
    for i in 0..N {
        let j = i.reverse_bits() >> (usize::BITS - N.trailing_zeros());
        if j > i {
            data.swap(i, j);
        }
    }
    let mut width = 2;
    while width <= N {
        for block in data.chunks_exact_mut(width) {
            let (left, right) = block.split_at_mut(width / 2);
            for (k, (a, b)) in left.iter_mut().zip(right).enumerate() {
                let [c, s] = roots[k * (N / width)];
                let s = if inverse { -s } else { s };
                let re = b[0] * c - b[1] * s;
                let im = b[1] * c + b[0] * s;
                *b = [a[0] - re, a[1] - im];
                *a = [a[0] + re, a[1] + im];
            }
        }
        width *= 2;
    }
}

pub(super) async fn estimate(clip: &[u8]) -> Result<Vec<u8>, String> {
    let roots: Vec<Bin> = (0..HOP)
        .map(|k| {
            let (s, c) = (-std::f32::consts::TAU * k as f32 / N as f32).sin_cos();
            [c, s]
        })
        .collect();
    // Two overlapping sine windows sum to unity after analysis and synthesis.
    let window: Vec<f32> = (0..N)
        .map(|i| (std::f32::consts::PI * (i as f32 + 0.5) / N as f32).sin())
        .collect();
    let mut data = vec![[0., 0.]; N];
    let mut tail = vec![0.; HOP];
    let mut out = clip[..44].to_vec();
    out.reserve(clip.len() - 44);
    let mut peak = 0;
    let frames = (clip.len() - 44) / 4;
    for start in (0..frames + HOP).step_by(HOP) {
        if start % (16 * HOP) == 0 {
            tokio::task::yield_now().await;
        }
        for (i, pair) in data.iter_mut().enumerate() {
            let n = start + i;
            *pair = if (HOP..frames + HOP).contains(&n) {
                let j = 44 + (n - HOP) * 4;
                let l = i16::from_le_bytes([clip[j], clip[j + 1]]) as f32;
                let r = i16::from_le_bytes([clip[j + 2], clip[j + 3]]) as f32;
                [(l + r) * 0.5 * window[i], (l - r) * 0.5 * window[i]]
            } else {
                [0., 0.]
            };
        }
        transform(&mut data, &roots, false);
        // Pack two real transforms into one complex FFT. Compare centre and
        // side power in each time-frequency bin instead of collapsing to mono.
        data[0] = [0., 0.];
        data[HOP] = [0., 0.];
        for k in 1..HOP {
            let [a, b] = data[k];
            let [c, d] = data[N - k];
            let (x, y) = ((a + c) * 0.5, (b - d) * 0.5);
            let centre = x * x + y * y;
            let sides = ((a - c) * (a - c) + (b + d) * (b + d)) * 0.25;
            let hz = k as f32 * 44100. / N as f32;
            let band = ((hz - 70.) / 100.).clamp(0., 1.) * ((9000. - hz) / 3500.).clamp(0., 1.);
            let gain = band * (centre - sides).max(0.) / (centre + 3. * sides + 1.);
            data[k] = [x * gain, y * gain];
            data[N - k] = [x * gain, -y * gain];
        }
        transform(&mut data, &roots, true);
        for i in 0..HOP {
            if start >= HOP && start - HOP + i < frames {
                let sample = (tail[i] + window[i] * data[i][0] / N as f32).round() as i16;
                peak = peak.max(sample.unsigned_abs());
                out.extend_from_slice(&sample.to_le_bytes());
                out.extend_from_slice(&sample.to_le_bytes());
            }
            tail[i] = window[i + HOP] * data[i + HOP][0] / N as f32;
        }
    }
    if peak < 2 {
        return Err("No centred vocal signal found in this mix.".into());
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    #[tokio::test]
    async fn centre_voice_rejects_wide_instruments_and_bass() {
        let mut wav = vec![0; 44];
        let mut voice = Vec::new();
        for i in 0..44100 {
            let t = std::f32::consts::TAU * i as f32 / 44100.;
            let singer = (440. * t).sin() * 9000.;
            let bass = (40. * t).sin() * 4000.;
            let wide = (770. * t).sin() * 5000.;
            voice.push(singer);
            for v in [singer + bass + wide, singer + bass - wide] {
                wav.extend_from_slice(&(v as i16).to_le_bytes());
            }
        }
        let result = super::estimate(&wav).await.unwrap();
        assert_eq!(result.len(), wav.len());
        let residual: f32 = result[44..]
            .as_chunks::<4>()
            .0
            .iter()
            .zip(voice)
            .map(|(f, v)| {
                assert_eq!(f[..2], f[2..]);
                (i16::from_le_bytes([f[0], f[1]]) as f32 - v).abs()
            })
            .sum();
        assert!(residual / 44100. < 300.);
        assert!(super::estimate(&vec![0; 44 + 4096]).await.is_err());
    }
}
