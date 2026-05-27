export function estimateBpm(samples, key, { minBpm, maxBpm }) {
  if (samples.length < 40) return null;

  const values = samples.map((sample) => sample[key]);
  const times = samples.map((sample) => sample.t);
  const duration = times.at(-1) - times[0];
  if (duration < 8) return null;

  const detrended = removeMovingAverage(values, Math.max(5, Math.round(values.length / 8)));
  const minLag = Math.max(2, Math.floor((60 / maxBpm) * samples.length / duration));
  const maxLag = Math.min(detrended.length - 2, Math.ceil((60 / minBpm) * samples.length / duration));
  if (maxLag <= minLag) return null;

  let bestLag = minLag;
  let bestCorr = -Infinity;
  let secondBest = -Infinity;

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const corr = normalizedAutocorrelation(detrended, lag);
    if (corr > bestCorr) {
      secondBest = bestCorr;
      bestCorr = corr;
      bestLag = lag;
    } else if (corr > secondBest) {
      secondBest = corr;
    }
  }

  const sampleRate = samples.length / duration;
  const bpm = (60 * sampleRate) / bestLag;
  const separation = bestCorr - Math.max(0, secondBest);
  const confidence = clamp(bestCorr * 0.75 + separation * 0.5, 0, 1);

  return { bpm, confidence };
}

function removeMovingAverage(values, window) {
  return values.map((value, index) => {
    const start = Math.max(0, index - window);
    const end = Math.min(values.length, index + window + 1);
    const slice = values.slice(start, end);
    const avg = slice.reduce((sum, item) => sum + item, 0) / slice.length;
    return value - avg;
  });
}

function normalizedAutocorrelation(values, lag) {
  let a = 0;
  let b = 0;
  let c = 0;

  for (let i = 0; i < values.length - lag; i += 1) {
    const x = values[i];
    const y = values[i + lag];
    a += x * y;
    b += x * x;
    c += y * y;
  }

  const denom = Math.sqrt(b * c);
  return denom > 0 ? a / denom : 0;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
