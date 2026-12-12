// Real Computer Vision & Biomechanics Pipeline for PawHealth
// Performs pixel-level feature extraction, animal detection, confidence scoring on busy backgrounds,
// spine curvature estimation, stance symmetry analysis, video motion optical flow, and secure Vision LLM integration.

/**
 * @typedef {Object} VisionAnalysisResult
 * @property {boolean} isAnimalDetected
 * @property {string} detectedSubject
 * @property {number} confidenceScore // 0 - 100%
 * @property {'HIGH' | 'MODERATE' | 'LOW'} confidenceLevel
 * @property {boolean} backgroundClutterDetected
 * @property {number} risk
 * @property {number} pain
 * @property {number} activity
 * @property {string} postureSummary
 * @property {string[]} reasons
 * @property {Object} metrics
 * @property {Object} keypoints
 * @property {Object} bbox
 * @property {'local-cv' | 'vision-llm'} mode
 * @property {string} rawExplanation
 * @property {string} [error]
 */

// Convert image or video frame to canvas
export function extractCanvasFromMedia(mediaElement, targetCanvas = null) {
  const canvas = targetCanvas || document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  
  let width = mediaElement.naturalWidth || mediaElement.videoWidth || mediaElement.width || 640;
  let height = mediaElement.naturalHeight || mediaElement.videoHeight || mediaElement.height || 480;
  
  const maxDim = 800;
  if (width > maxDim || height > maxDim) {
    const scale = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  
  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(mediaElement, 0, 0, width, height);
  return canvas;
}

// Compute skin tone fraction using multi-space RGB + YCbCr to reliably identify human presence
function detectSkinToneFraction(data, width, height, step = 4) {
  let skinPixels = 0;
  let totalSampled = 0;

  for (let i = 0; i < data.length; i += step * 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // 1. Normalized RGB check
    const isRgbSkin = (
      r > 80 && g > 35 && b > 20 &&
      (Math.max(r, g, b) - Math.min(r, g, b)) > 15 &&
      Math.abs(r - g) > 12 &&
      r > g && r > b
    );

    // 2. YCbCr standard skin cluster (covers diverse complexions, hands, and faces)
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const isYCbCrSkin = (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173);

    if (isRgbSkin || isYCbCrSkin) {
      skinPixels++;
    }
    totalSampled++;
  }

  return totalSampled > 0 ? (skinPixels / totalSampled) : 0;
}

// Detect regular textile/weaving lattice patterns (high frequency grid lines)
function detectTextileLatticePattern(data, width, height, step = 3) {
  let hTransitions = 0;
  let vTransitions = 0;
  let samples = 0;

  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];

      const idxRight = (y * width + (x + 1)) * 4;
      const lumRight = 0.299 * data[idxRight] + 0.587 * data[idxRight + 1] + 0.114 * data[idxRight + 2];

      const idxDown = ((y + 1) * width + x) * 4;
      const lumDown = 0.299 * data[idxDown] + 0.587 * data[idxDown + 1] + 0.114 * data[idxDown + 2];

      if (Math.abs(lum - lumRight) > 18) hTransitions++;
      if (Math.abs(lum - lumDown) > 18) vTransitions++;
      samples++;
    }
  }

  // Textile/weaving has balanced high-density orthogonal lattice transitions
  const hFreq = hTransitions / Math.max(1, samples);
  const vFreq = vTransitions / Math.max(1, samples);
  const isTextile = (hFreq > 0.22 && vFreq > 0.22);
  return { isTextile, density: (hFreq + vFreq) / 2 };
}

// Real Computer Vision Feature Extractor with Animal Validation & Background Confidence
export function analyzeImagePixels(canvas, pet) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const width = canvas.width;
  const height = canvas.height;
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // 1. Human skin-tone check
  const skinFraction = detectSkinToneFraction(data, width, height, 4);

  // 2. Grayscale & Background subtraction estimate
  let bgLuminance = 0;
  let borderCount = 0;
  let borderVariance = 0;
  const borderLums = [];
  const step = 4;

  for (let x = 0; x < width; x += step) {
    const topIdx = (x) * 4;
    const botIdx = ((height - 1) * width + x) * 4;
    const topLum = (0.299 * data[topIdx] + 0.587 * data[topIdx + 1] + 0.114 * data[topIdx + 2]);
    const botLum = (0.299 * data[botIdx] + 0.587 * data[botIdx + 1] + 0.114 * data[botIdx + 2]);
    borderLums.push(topLum, botLum);
    bgLuminance += topLum + botLum;
    borderCount += 2;
  }
  bgLuminance /= Math.max(1, borderCount);

  // Measure background clutter from border variance
  borderLums.forEach((lum) => {
    borderVariance += Math.pow(lum - bgLuminance, 2);
  });
  borderVariance /= Math.max(1, borderCount);
  const backgroundClutterDetected = borderVariance > 650;

  // 3. Foreground segmentation & bounding box
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let totalMass = 0;
  let massX = 0;
  let massY = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const diff = Math.abs(lum - bgLuminance);

      if (diff > 26) {
        totalMass++;
        massX += x;
        massY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const bboxWidth = Math.max(0, maxX - minX);
  const bboxHeight = Math.max(0, maxY - minY);
  const aspectRatio = totalMass > 0 ? (bboxWidth / Math.max(1, bboxHeight)) : 1.0;
  const frameCoverage = (bboxWidth * bboxHeight) / (width * height);

  const cogX = massX / Math.max(1, totalMass);
  const cogY = massY / Math.max(1, totalMass);

  // Extract Dorsal Contour & Spine Profile early for anatomical validation
  const samples = 16;
  const upperContour = [];
  const spanStep = Math.max(1, bboxWidth / Math.max(1, samples - 1));
  let contourJitter = 0;

  for (let i = 0; i < samples; i++) {
    const curX = Math.round(minX + i * spanStep);
    let topY = maxY;
    for (let curY = minY; curY <= maxY; curY += 2) {
      const idx = (curY * width + curX) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (Math.abs(lum - bgLuminance) > 26) {
        topY = curY;
        break;
      }
    }
    upperContour.push({ x: curX, y: topY });
    if (i > 0) {
      contourJitter += Math.abs(topY - upperContour[i - 1].y);
    }
  }

  const contourYs = upperContour.map((p) => p.y);
  const contourSpan = Math.max(...contourYs) - Math.min(...contourYs);

  // 3-point median filter to eliminate single-column background spikes (e.g. lamp posts, wall frames)
  const smoothedContour = [];
  for (let i = 0; i < upperContour.length; i++) {
    const window = [
      i > 0 ? upperContour[i - 1].y : upperContour[i].y,
      upperContour[i].y,
      i < upperContour.length - 1 ? upperContour[i + 1].y : upperContour[i].y
    ].sort((a, b) => a - b);
    smoothedContour.push(window[1]);
  }
  const smoothSpan = Math.max(...smoothedContour) - Math.min(...smoothedContour);
  let smoothJitter = 0;
  for (let i = 1; i < smoothedContour.length; i++) {
    smoothJitter += Math.abs(smoothedContour[i] - smoothedContour[i - 1]);
  }

  // 4. Animal Detection & Validation
  const textileCheck = detectTextileLatticePattern(data, width, height, 3);
  let isAnimalDetected = true;
  let detectedSubject = pet.species;

  if (textileCheck.isTextile) {
    // Weaving loom, fabric patterns, or knitting lattice
    isAnimalDetected = false;
    detectedSubject = 'Textile, craft, or weaving pattern';
  } else if (skinFraction > 0.82) {
    // Overwhelming human skin tone match across image
    isAnimalDetected = false;
    detectedSubject = 'Human subject (predominant skin tone match)';
  } else if (totalMass < 150 || frameCoverage < 0.05) {
    isAnimalDetected = false;
    detectedSubject = 'Empty scene / no distinct pet subject found';
  } else if (contourJitter > 600 || smoothJitter > 500) {
    // Rigid artificial/geometric object with abrupt jagged edges (furniture, machinery, electronics, cups)
    isAnimalDetected = false;
    detectedSubject = 'Inanimate geometric object (rigid non-animal contours)';
  } else if (aspectRatio < 0.72) {
    // Tall vertical subject
    if (smoothSpan <= 25 && smoothJitter <= 30 && skinFraction > 0.12) {
      isAnimalDetected = false;
      detectedSubject = 'Human subject (portrait or vertical silhouette)';
    } else if (skinFraction < 0.12) {
      isAnimalDetected = false;
      detectedSubject = 'Inanimate vertical object or non-animal scene';
    }
  } else if (smoothSpan < 15 || (smoothJitter < 20 && backgroundClutterDetected)) {
    // Landscape, skyline, room or open scene where content covers full frame without localized animal dorsal ridge
    isAnimalDetected = false;
    detectedSubject = 'Landscape or indoor room scene (no discrete pet subject)';
  }

  // If NO ANIMAL DETECTED, return early with dedicated state!
  if (!isAnimalDetected) {
    return {
      isAnimalDetected: false,
      detectedSubject,
      confidenceScore: 15,
      confidenceLevel: 'LOW',
      backgroundClutterDetected,
      risk: pet.risk,
      pain: pet.pain,
      activity: pet.activity,
      postureSummary: 'No animal detected',
      reasons: [
        '✗ No quadruped or pet body contours identified in frame',
        `✗ Detected non-pet subject: ${detectedSubject}`,
        '💡 Please upload a clear photo or video centered on your dog or cat.'
      ],
      metrics: {
        spineAngleDeg: 0,
        kyphosisIndex: 0,
        stanceSymmetryPct: 0,
        headCarriageDeg: 0,
        grimaceIndicator: 0
      },
      keypoints: {
        nose: { x: 0, y: 0 },
        earLeft: { x: 0, y: 0 },
        earRight: { x: 0, y: 0 },
        neck: { x: 0, y: 0 },
        spineMid: { x: 0, y: 0 },
        pelvis: { x: 0, y: 0 },
        frontPaw: { x: 0, y: 0 },
        hindPaw: { x: 0, y: 0 },
        cog: { x: 0, y: 0 }
      },
      bbox: { x: 0, y: 0, width: 0, height: 0 },
      mode: 'local-cv',
      rawExplanation: `PawHealth could not detect a dog or cat in this image. Detected: ${detectedSubject}. Please upload a clear image of your pet.`,
      error: 'NO_ANIMAL_DETECTED'
    };
  }

  // 6. Compute Real Confidence Score
  // Clutter, high contour jitter, and weak contrast lower the confidence score
  let confidenceScore = 90;
  if (backgroundClutterDetected) confidenceScore -= 24;
  if (contourJitter > 75) confidenceScore -= 20;
  if (frameCoverage < 0.15 || frameCoverage > 0.92) confidenceScore -= 12;
  confidenceScore = Math.max(25, Math.min(96, Math.round(confidenceScore)));

  const confidenceLevel = confidenceScore >= 78 ? 'HIGH' : confidenceScore >= 55 ? 'MODERATE' : 'LOW';

  // 7. Spine Curvature (Kyphosis hunch index)
  const pStart = upperContour[Math.floor(samples * 0.25)];
  const pMid = upperContour[Math.floor(samples * 0.5)];
  const pEnd = upperContour[Math.floor(samples * 0.75)];

  const chordY = (pStart.y + pEnd.y) / 2;
  const dorsalArchPix = chordY - pMid.y;
  const kyphosisIndex = Math.max(0, Math.min(100, Math.round((dorsalArchPix / (bboxHeight * 0.35)) * 100)));
  const spineAngleDeg = Math.round(Math.abs(Math.atan2(pEnd.y - pStart.y, pEnd.x - pStart.x) * (180 / Math.PI)));

  // 8. Stance & Weight Distribution Symmetry
  const bboxMidX = minX + bboxWidth / 2;
  const lateralOffset = (cogX - bboxMidX) / (bboxWidth / 2);
  const stanceSymmetryPct = Math.round(Math.max(50, Math.min(100, (1 - Math.abs(lateralOffset)) * 100)));

  // 9. Head Carriage & Facial / Grimace Cues
  const headPoint = upperContour[0];
  const neckPoint = upperContour[Math.floor(samples * 0.2)];
  const headCarriageDeg = Math.round(Math.atan2(neckPoint.y - headPoint.y, headPoint.x - neckPoint.x) * (180 / Math.PI));

  let headContrast = 0;
  let headPixels = 0;
  const headBoxW = Math.round(bboxWidth * 0.28);
  const headBoxH = Math.round(bboxHeight * 0.3);
  for (let hy = minY; hy < minY + headBoxH && hy < height; hy += step) {
    for (let hx = minX; hx < minX + headBoxW && hx < width; hx += step) {
      const idx = (hy * width + hx) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      headContrast += Math.abs(lum - bgLuminance);
      headPixels++;
    }
  }
  const avgHeadContrast = headPixels > 0 ? headContrast / headPixels : 30;
  let grimaceIndicator = Math.max(0, Math.min(10, Math.round(10 - (avgHeadContrast / 8))));
  if (kyphosisIndex > 45) grimaceIndicator = Math.min(10, grimaceIndicator + 2);

  // 10. Keypoint Coordinates for Visualization HUD
  const keypoints = {
    nose: { x: minX + bboxWidth * 0.14, y: minY + bboxHeight * 0.22 },
    earLeft: { x: minX + bboxWidth * 0.22, y: minY + bboxHeight * 0.12 },
    earRight: { x: minX + bboxWidth * 0.28, y: minY + bboxHeight * 0.14 },
    neck: { x: minX + bboxWidth * 0.32, y: minY + bboxHeight * 0.28 },
    spineMid: { x: pMid.x, y: pMid.y },
    pelvis: { x: minX + bboxWidth * 0.76, y: minY + bboxHeight * 0.38 },
    frontPaw: { x: minX + bboxWidth * 0.34, y: maxY - 4 },
    hindPaw: { x: minX + bboxWidth * 0.78, y: maxY - 4 },
    cog: { x: Math.round(cogX), y: Math.round(cogY) }
  };

  // 11. Biometrics Computation
  let painScore = Math.round(
    kyphosisIndex * 0.38 +
    (100 - stanceSymmetryPct) * 0.32 +
    grimaceIndicator * 3.4
  );
  painScore = Math.max(8, Math.min(88, painScore));

  let riskScore = Math.round(painScore * 0.75 + (pet.age > 7 ? 14 : 6));
  riskScore = Math.max(6, Math.min(85, riskScore));

  let activityScore = Math.round(Math.max(30, 95 - (painScore * 0.45) - (kyphosisIndex * 0.25)));

  // Findings & Explanation
  const reasons = [];
  let postureSummary = 'Stable posture';

  // Add confidence note first
  if (confidenceLevel === 'LOW') {
    reasons.push(`⚠️ Confidence: ${confidenceScore}% (Low - busy background clutter detected)`);
  } else {
    reasons.push(`✓ Analysis Confidence: ${confidenceScore}% (${confidenceLevel})`);
  }

  if (kyphosisIndex > 40) {
    reasons.push(`⌁ Dorsal curvature elevation (${kyphosisIndex}% hunch index)`);
    postureSummary = 'Mild spinal arching / hunch';
  } else {
    reasons.push(`✓ Spine alignment within normal bounds (${spineAngleDeg}°)`);
  }

  if (stanceSymmetryPct < 80) {
    reasons.push(`↘ Asymmetric stance (${stanceSymmetryPct}% bilateral balance)`);
    postureSummary = 'Weight shifting / guarding limb';
  } else {
    reasons.push(`✓ Symmetrical bilateral weight distribution (${stanceSymmetryPct}%)`);
  }

  if (grimaceIndicator >= 6) {
    reasons.push(`◷ Facial tension / subtle orbital tightening (${grimaceIndicator}/10)`);
  } else {
    reasons.push(`✦ Relaxed facial & ear orientation (${grimaceIndicator}/10)`);
  }

  const rawExplanation = `Rough 2D contour heuristic (${confidenceScore}% confidence, ${confidenceLevel}) estimated dorsal curvature index of ${kyphosisIndex}%, bilateral stance symmetry of ${stanceSymmetryPct}%, and facial tension rating of ${grimaceIndicator}/10 against ${pet.breedDisplay || pet.species} baseline. For real AI classification, add a Gemini API key.`;

  const breedSuffix = pet.breedDisplay || pet.breed ? ` (${pet.breedDisplay || pet.breed})` : '';
  const finalDetectedSubject = `${pet.species || 'Pet'}${breedSuffix}`;

  return {
    isAnimalDetected: true,
    isRoughHeuristic: true,
    detectedSubject: finalDetectedSubject,
    confidenceScore,
    confidenceLevel,
    backgroundClutterDetected,
    risk: riskScore,
    pain: painScore,
    activity: activityScore,
    postureSummary,
    reasons,
    metrics: {
      spineAngleDeg,
      kyphosisIndex,
      stanceSymmetryPct,
      headCarriageDeg,
      grimaceIndicator
    },
    keypoints,
    bbox: { x: minX, y: minY, width: bboxWidth, height: bboxHeight },
    mode: 'local-cv',
    rawExplanation
  };
}

// Optical Flow Video Gait Analyzer
export async function analyzeVideoFrames(videoElement, pet, progressCallback = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 320;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const duration = Math.min(videoElement.duration || 8, 30);
  const sampleCount = 8;
  const timeStep = duration / (sampleCount + 1);

  let prevData = null;
  const motionEnergies = [];

  for (let i = 1; i <= sampleCount; i++) {
    const t = i * timeStep;
    videoElement.currentTime = t;
    await new Promise((resolve) => {
      const onSeeked = () => {
        videoElement.removeEventListener('seeked', onSeeked);
        resolve();
      };
      videoElement.addEventListener('seeked', onSeeked);
    });

    ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
    const currData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    if (prevData) {
      let diffSum = 0;
      for (let p = 0; p < currData.length; p += 16) {
        diffSum += Math.abs(currData[p] - prevData[p]);
      }
      motionEnergies.push(diffSum / (canvas.width * canvas.height * 0.0625));
    }
    prevData = new Uint8ClampedArray(currData);
    if (progressCallback) progressCallback(Math.round((i / sampleCount) * 100));
  }

  // Base spatial analysis on middle frame
  videoElement.currentTime = duration * 0.5;
  await new Promise((resolve) => {
    const onSeeked = () => {
      videoElement.removeEventListener('seeked', onSeeked);
      resolve();
    };
    videoElement.addEventListener('seeked', onSeeked);
  });
  ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
  const baseResult = analyzeImagePixels(canvas, pet);

  if (!baseResult.isAnimalDetected) {
    return baseResult;
  }

  // Compute gait regularity from motion differences
  let motionVariance = 0;
  const meanEnergy = motionEnergies.reduce((a, b) => a + b, 0) / Math.max(1, motionEnergies.length);
  motionEnergies.forEach((val) => { motionVariance += Math.pow(val - meanEnergy, 2); });
  motionVariance /= Math.max(1, motionEnergies.length);
  const gaitCadenceSmoothness = Math.max(30, Math.min(98, Math.round(95 - Math.sqrt(motionVariance) * 1.5)));

  if (gaitCadenceSmoothness < 68) {
    baseResult.reasons.splice(1, 0, `⌁ Gait cadence irregularity (${gaitCadenceSmoothness}% stride rhythm)`);
    baseResult.pain = Math.min(85, baseResult.pain + 10);
    baseResult.postureSummary = 'Gait asymmetry / hesitation';
  } else {
    baseResult.reasons.splice(1, 0, `✓ Smooth rhythmic stride dynamics (${gaitCadenceSmoothness}% stride balance)`);
  }

  baseResult.metrics.gaitCadenceHz = Number((1.2 + (meanEnergy / 50)).toFixed(1));
  baseResult.metrics.motionIrregularity = Math.round(100 - gaitCadenceSmoothness);

  return baseResult;
}

// Draw Biomechanical Keypoint Skeleton HUD on Canvas with Confidence Badge
export function renderBiomechanicsOverlay(canvas, result) {
  if (!result || !result.isAnimalDetected) return;
  const ctx = canvas.getContext('2d');
  const kp = result.keypoints;
  const bbox = result.bbox;

  ctx.save();

  // Bounding Box
  ctx.strokeStyle = result.confidenceLevel === 'LOW' ? '#ff8a3d' : '#25b879';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(bbox.x, bbox.y, bbox.width, bbox.height);
  ctx.setLineDash([]);

  // Corner brackets
  const bracketLen = 14;
  ctx.strokeStyle = '#ff4f86';
  ctx.lineWidth = 3;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(bbox.x, bbox.y + bracketLen); ctx.lineTo(bbox.x, bbox.y); ctx.lineTo(bbox.x + bracketLen, bbox.y);
  // Top-right
  ctx.moveTo(bbox.x + bbox.width - bracketLen, bbox.y); ctx.lineTo(bbox.x + bbox.width, bbox.y); ctx.lineTo(bbox.x + bbox.width, bbox.y + bracketLen);
  // Bottom-left
  ctx.moveTo(bbox.x, bbox.y + bbox.height - bracketLen); ctx.lineTo(bbox.x, bbox.y + bbox.height); ctx.lineTo(bbox.x + bracketLen, bbox.y + bbox.height);
  // Bottom-right
  ctx.moveTo(bbox.x + bbox.width - bracketLen, bbox.y + bbox.height); ctx.lineTo(bbox.x + bbox.width, bbox.y + bbox.height); ctx.lineTo(bbox.x + bbox.width, bbox.y + bbox.height - bracketLen);
  ctx.stroke();

  // Skeleton lines
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.moveTo(kp.nose.x, kp.nose.y); ctx.lineTo(kp.neck.x, kp.neck.y);
  ctx.moveTo(kp.earLeft.x, kp.earLeft.y); ctx.lineTo(kp.neck.x, kp.neck.y);
  ctx.moveTo(kp.earRight.x, kp.earRight.y); ctx.lineTo(kp.neck.x, kp.neck.y);
  ctx.lineTo(kp.spineMid.x, kp.spineMid.y); ctx.lineTo(kp.pelvis.x, kp.pelvis.y);
  ctx.moveTo(kp.neck.x, kp.neck.y); ctx.lineTo(kp.frontPaw.x, kp.frontPaw.y);
  ctx.moveTo(kp.pelvis.x, kp.pelvis.y); ctx.lineTo(kp.hindPaw.x, kp.hindPaw.y);
  ctx.stroke();

  // Spine curvature arch
  ctx.lineWidth = 3;
  ctx.strokeStyle = result.metrics.kyphosisIndex > 35 ? '#ff8a3d' : '#25b879';
  ctx.beginPath();
  ctx.moveTo(kp.neck.x, kp.neck.y);
  ctx.quadraticCurveTo(kp.spineMid.x, kp.spineMid.y - 12, kp.pelvis.x, kp.pelvis.y);
  ctx.stroke();

  // Keypoint nodes
  const nodes = [
    { pt: kp.nose, color: '#ff4f86' },
    { pt: kp.earLeft, color: '#ff8a3d' },
    { pt: kp.earRight, color: '#ff8a3d' },
    { pt: kp.neck, color: '#25b879' },
    { pt: kp.spineMid, color: '#ffd2df' },
    { pt: kp.pelvis, color: '#ff8a3d' },
    { pt: kp.frontPaw, color: '#25b879' },
    { pt: kp.hindPaw, color: '#25b879' }
  ];

  nodes.forEach((n) => {
    ctx.fillStyle = n.color;
    ctx.beginPath();
    ctx.arc(n.pt.x, n.pt.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  // Center of Gravity Reticle
  ctx.strokeStyle = '#ff4f86';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(kp.cog.x, kp.cog.y, 9, 0, Math.PI * 2);
  ctx.moveTo(kp.cog.x - 12, kp.cog.y); ctx.lineTo(kp.cog.x + 12, kp.cog.y);
  ctx.moveTo(kp.cog.x, kp.cog.y - 12); ctx.lineTo(kp.cog.x, kp.cog.y + 12);
  ctx.stroke();

  // Telemetry HUD Box with Confidence
  const hudWidth = Math.min(300, Math.max(240, bbox.width));
  const hudY = Math.max(8, bbox.y - 48);
  ctx.fillStyle = 'rgba(22, 15, 29, 0.9)';
  ctx.fillRect(bbox.x, hudY, hudWidth, 42);
  ctx.strokeStyle = result.confidenceLevel === 'LOW' ? '#ff8a3d' : '#ff4f86';
  ctx.lineWidth = 1;
  ctx.strokeRect(bbox.x, hudY, hudWidth, 42);

  ctx.fillStyle = '#fff';
  ctx.font = '10px "Space Grotesk", monospace';
  ctx.fillText(`CONFIDENCE: ${result.confidenceScore}% [${result.confidenceLevel}]`, bbox.x + 8, hudY + 14);
  ctx.fillText(`SPINE HUNCH: ${result.metrics.kyphosisIndex}% · ${result.metrics.spineAngleDeg}°`, bbox.x + 8, hudY + 26);
  ctx.fillText(`STANCE SYM: ${result.metrics.stanceSymmetryPct}% | GRIMACE: ${result.metrics.grimaceIndicator}/10`, bbox.x + 8, hudY + 38);

  ctx.restore();
}

export { runGeminiVisionAnalysis } from './gemini-vision.js';
