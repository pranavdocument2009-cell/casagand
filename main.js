/* ==========================================================================
   CASAGRAND MOONDANCE - PREMIUM CINEMATIC SCROLL MOTOR (OPTIMIZED)
   ========================================================================== */

import './firebase-config.js';

// Configuration
const totalFrames = 300;
const preloadLimit = 30; // Critical frames needed for initial interaction

// Globals
const images = [];
let loadedCount = 0;
let currentFrame = 0;
let targetFrame = 0;
let isLoaded = false;
let isLoopRunning = false;
let rafId = null;
let resizeTimeout = null;
let lastTime = 0;

// Layout metrics caching
let cachedDocHeight = 0;
let cachedInnerHeight = 0;

// Cached DOM elements
const elements = {
  canvas: null,
  ctx: null,
  loader: null,
  loaderBar: null,
  loaderText: null,
  dots: [],
  navLinks: [],
  slides: [],
  outroTourBtn: null,
  outroBrochureBtn: null
};

// Sections configuration mapping frame ranges to textual content slides
const slidesConfig = [
  { id: 'slide-entrance', start: 0, peak: 9, end: 22 },
  { id: 'slide-living', start: 22, peak: 36, end: 58 },
  { id: 'slide-dining', start: 58, peak: 82, end: 105 },
  { id: 'slide-kitchen', start: 105, peak: 120, end: 135 },
  { id: 'slide-utility', start: 135, peak: 147, end: 160 },
  { id: 'slide-bedroom', start: 160, peak: 185, end: 215 },
  { id: 'slide-bathroom', start: 215, peak: 240, end: 269 },
  { id: 'slide-balcony', start: 269, peak: 284, end: 293 },
  { id: 'slide-outro', start: 293, peak: 296, end: 300 }
];

// Mapping scroll-section element IDs to slide configuration indices
const sectionIds = [
  'sec-entrance',
  'sec-living',
  'sec-dining',
  'sec-kitchen',
  'sec-utility',
  'sec-bedroom',
  'sec-bathroom',
  'sec-balcony',
  'sec-outro'
];

// Cache DOM elements for quick access
function cacheDOMElements() {
  elements.canvas = document.getElementById('cinema-canvas');
  elements.ctx = elements.canvas.getContext('2d');
  elements.loader = document.getElementById('loader');
  elements.loaderBar = document.getElementById('loader-bar');
  elements.loaderText = document.getElementById('loader-text');
  
  elements.dots = Array.from(document.querySelectorAll('.dot'));
  elements.navLinks = Array.from(document.querySelectorAll('.nav-link'));
  
  elements.slides = slidesConfig.map(slide => {
    const el = document.getElementById(slide.id);
    return {
      id: slide.id,
      el: el,
      config: slide,
      lastOpacity: -1,
      lastTransform: '',
      lastActive: null
    };
  });
  
  elements.outroTourBtn = document.getElementById('btn-outro-tour');
  elements.outroBrochureBtn = document.getElementById('btn-outro-brochure');
}

// Update scrollable document heights once and cache them
function updateLayoutMetrics() {
  cachedInnerHeight = window.innerHeight;
  cachedDocHeight = document.documentElement.scrollHeight - cachedInnerHeight;
}

// Initialize preloader
function initPreloader() {
  // Pre-allocate the images array with nulls
  for (let i = 0; i < totalFrames; i++) {
    images.push(null);
  }
  
  // Set up critical preloading (first 25 frames)
  let criticalLoadedCount = 0;
  
  // Cache loader elements locally first since DOM caching runs after critical load
  const loaderBarLocal = document.getElementById('loader-bar');
  const loaderTextLocal = document.getElementById('loader-text');
  
  for (let i = 1; i <= preloadLimit; i++) {
    const img = new Image();
    const padNum = String(i).padStart(3, '0');
    
    img.src = `/frames/frame-${padNum}.jpg`;
    img.decode().then(() => {
      images[i - 1] = img;
      criticalLoadedCount++;
      
      const percent = Math.round((criticalLoadedCount / preloadLimit) * 100);
      if (loaderBarLocal) loaderBarLocal.style.width = `${percent}%`;
      if (loaderTextLocal) loaderTextLocal.textContent = `Initializing experience... ${percent}%`;
      
      if (criticalLoadedCount === preloadLimit && !isLoaded) {
        completePreloading();
      }
    }).catch((err) => {
      console.warn(`Critical frame failed to load/decode: /frames/frame-${padNum}.jpg`, err);
      criticalLoadedCount++;
      
      const percent = Math.round((criticalLoadedCount / preloadLimit) * 100);
      if (loaderBarLocal) loaderBarLocal.style.width = `${percent}%`;
      if (loaderTextLocal) loaderTextLocal.textContent = `Initializing experience... ${percent}%`;
      
      if (criticalLoadedCount === preloadLimit && !isLoaded) {
        completePreloading();
      }
    });
  }
}

// Complete critical load and reveal content
function completePreloading() {
  isLoaded = true;
  
  cacheDOMElements();
  updateLayoutMetrics();
  
  // Fade out loader screen
  if (elements.loader) {
    elements.loader.style.opacity = '0';
    setTimeout(() => {
      elements.loader.style.display = 'none';
    }, 850);
  }
  
  // Fit canvas sizes to window
  resizeCanvas();
  
  // Initial frame render
  drawFrame(0);
  updateNarrativeUI(0);
  
  // Setup event listeners
  window.addEventListener('resize', handleResize);
  window.addEventListener('scroll', handleScroll, { passive: true });
  
  setupNavigation();
  
  // Start the background progressive loading of remaining frames
  loadRemainingFramesProgressively();
  
  // Start animation loop
  startLoop();
}

// Get optimized Device Pixel Ratio based on viewport and asset dimensions
function getDPR() {
  // If the viewport width is larger than or equal to the source image width (1280),
  // cap DPR at 1 to prevent double-scaling blur and maintain maximum sharpness.
  // Otherwise, cap at 2 for sharp Retina scaling on mobile/tablet devices.
  return window.innerWidth >= 1280 ? 1 : Math.min(window.devicePixelRatio || 1, 2);
}

// Draw a specific image frame to the canvas with object-fit: cover calculation
function drawFrame(frameIndex) {
  const index = Math.min(Math.max(Math.floor(frameIndex), 0), totalFrames - 1);
  const img = images[index];
  
  if (!img || !img.complete) return;
  
  // ClearRect is skipped because the frame images cover 100% of the canvas bounds
  const dpr = getDPR();
  const canvasWidth = elements.canvas.width / dpr;
  const canvasHeight = elements.canvas.height / dpr;
  
  const imgRatio = img.width / img.height;
  const canvasRatio = canvasWidth / canvasHeight;
  
  let drawWidth, drawHeight, drawX, drawY;
  
  if (canvasRatio > imgRatio) {
    // Canvas is wider than image aspect ratio
    drawWidth = canvasWidth;
    drawHeight = canvasWidth / imgRatio;
    drawX = 0;
    drawY = (canvasHeight - drawHeight) / 2;
  } else {
    // Canvas is taller than image aspect ratio
    drawWidth = canvasHeight * imgRatio;
    drawHeight = canvasHeight;
    drawX = (canvasWidth - drawWidth) / 2;
    drawY = 0;
  }
  
  // Ensure high quality image rendering and scaling
  elements.ctx.imageSmoothingEnabled = true;
  elements.ctx.imageSmoothingQuality = 'high';
  
  elements.ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);
}

// Adjust canvas display dimensions dynamically with capped DPR
function resizeCanvas() {
  const dpr = getDPR();
  
  elements.canvas.width = window.innerWidth * dpr;
  elements.canvas.height = window.innerHeight * dpr;
  elements.canvas.style.width = `${window.innerWidth}px`;
  elements.canvas.style.height = `${window.innerHeight}px`;
  
  elements.ctx.scale(dpr, dpr);
  
  // Ensure high quality image smoothing is active
  elements.ctx.imageSmoothingEnabled = true;
  elements.ctx.imageSmoothingQuality = 'high';
  
  // Re-draw current frame immediately on resize
  drawFrame(currentFrame);
}

// Handle scroll tracking
function handleScroll() {
  const scrollTop = window.scrollY;
  if (cachedDocHeight <= 0) return;
  
  const scrollFraction = scrollTop / cachedDocHeight;
  targetFrame = scrollFraction * (totalFrames - 1);
  
  startLoop();
}

// Handle window resizing with debouncing to prevent layout thrashing
function handleResize() {
  resizeCanvas();
  
  if (resizeTimeout) {
    clearTimeout(resizeTimeout);
  }
  
  resizeTimeout = setTimeout(() => {
    updateLayoutMetrics();
    const scrollTop = window.scrollY;
    if (cachedDocHeight > 0) {
      const scrollFraction = scrollTop / cachedDocHeight;
      targetFrame = scrollFraction * (totalFrames - 1);
    }
    startLoop();
  }, 100);
}

// Setup navigation links & dot click events using cached elements
function setupNavigation() {
  const sections = sectionIds.map(id => document.getElementById(id));
  
  // Helper scroll function to center section in viewport
  function scrollToSectionIndex(index) {
    if (sections[index]) {
      sections[index].scrollIntoView({ behavior: 'smooth' });
    }
  }
  
  elements.dots.forEach(dot => {
    dot.addEventListener('click', () => {
      const slideIdx = parseInt(dot.getAttribute('data-slide'), 10);
      scrollToSectionIndex(slideIdx);
    });
  });
  
  elements.navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const secIdx = parseInt(link.getAttribute('data-section'), 10);
      scrollToSectionIndex(secIdx);
    });
  });

  // Outro CTA click events
  if (elements.outroTourBtn) {
    elements.outroTourBtn.addEventListener('click', () => {
      alert('Thank you for your interest! A private tour scheduler will open shortly.');
    });
  }
  
  if (elements.outroBrochureBtn) {
    elements.outroBrochureBtn.addEventListener('click', () => {
      alert('Your download for the Casagrand Moondance brochure has started.');
    });
  }
}

// Controls execution of the animation loop (Run-on-Demand)
function startLoop() {
  if (!isLoopRunning && isLoaded) {
    isLoopRunning = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(updateLoop);
  }
}

// Main physics simulation and update render loop
function updateLoop(time) {
  if (!isLoaded) {
    isLoopRunning = false;
    return;
  }
  
  const deltaTime = time - lastTime;
  lastTime = time;
  
  // Cap deltaTime to avoid huge jumps if tab was inactive
  const dt = Math.min(deltaTime, 50);
  
  const delta = targetFrame - currentFrame;
  const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  
  // Base easing is 0.07 per frame at 60fps (approx 16.6ms)
  // Normalize easing based on time elapsed:
  const baseEasing = isReducedMotion ? 1.0 : 0.07;
  // Time-normalized LERP factor: 1 - (1 - baseEasing) ^ (dt / 16.66)
  const easingFactor = isReducedMotion ? 1.0 : (1 - Math.pow(1 - baseEasing, dt / 16.66));
  
  // Prioritize loading frames around current and target scroll indexes
  if (!images[Math.floor(targetFrame)]) {
    prioritizeFrameLoad(targetFrame);
  }
  
  if (Math.abs(delta) > 0.001) {
    currentFrame += delta * easingFactor;
    currentFrame = Math.max(0, Math.min(currentFrame, totalFrames - 1));
    
    drawFrame(currentFrame);
    updateNarrativeUI(currentFrame);
    
    rafId = requestAnimationFrame(updateLoop);
  } else {
    // Settle animation exactly at targetFrame
    currentFrame = targetFrame;
    drawFrame(currentFrame);
    updateNarrativeUI(currentFrame);
    isLoopRunning = false;
    rafId = null;
  }
}

// Static tracking variable for updateNarrativeUI
let lastActiveIndex = -1;

// Calculate narrative overlays opacities & toggle active classes
function updateNarrativeUI(frameVal) {
  const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  
  // Calculate and update the active dot/header navigation link
  let activeIndex = 0;
  
  // Find which slide zone the current frame belongs to
  for (let i = 0; i < slidesConfig.length; i++) {
    const slide = slidesConfig[i];
    if (frameVal >= slide.start && frameVal <= slide.end) {
      activeIndex = i;
      break;
    }
    // Fallback logic for boundary cases
    if (i < slidesConfig.length - 1 && frameVal > slide.end && frameVal < slidesConfig[i + 1].start) {
      activeIndex = i;
    }
  }

  // Update slide opacities and transformations
  elements.slides.forEach((slide) => {
    const el = slide.el;
    if (!el) return;
    
    let opacity = 0;
    const config = slide.config;
    
    // Check if the current frame is in the slide's active zone
    if (frameVal >= config.start && frameVal <= config.end) {
      if (frameVal < config.peak) {
        // Fading in: linearly scale from 0 to 1
        opacity = (frameVal - config.start) / (config.peak - config.start);
      } else {
        // Fading out: linearly scale from 1 to 0
        opacity = 1 - (frameVal - config.peak) / (config.end - config.peak);
      }
    }
    
    // Apply changes only if they differ from the previous state to save rendering work
    const roundedOpacity = parseFloat(opacity.toFixed(3));
    const activeStateChanged = (roundedOpacity > 0.05) !== slide.lastActive;
    
    if (roundedOpacity !== slide.lastOpacity) {
      el.style.opacity = roundedOpacity;
      slide.lastOpacity = roundedOpacity;
      
      // Calculate layout shift-free GPU transform
      let transformStr = '';
      if (!isReducedMotion) {
        const translateY = (1 - roundedOpacity) * 30; // 30px offset
        if (slide.id === 'slide-outro') {
          // Centered slide outro requires absolute centering transforms combined
          transformStr = `translate(-50%, calc(-50% + ${translateY}px))`;
        } else {
          transformStr = `translateY(${translateY}px)`;
        }
      } else {
        // Reduced motion mode has zero translateY motion (fades only)
        if (slide.id === 'slide-outro') {
          transformStr = 'translate(-50%, -50%)';
        } else {
          transformStr = 'none';
        }
      }
      
      if (transformStr !== slide.lastTransform) {
        el.style.transform = transformStr;
        slide.lastTransform = transformStr;
      }
    }
    
    if (activeStateChanged) {
      const isActive = roundedOpacity > 0.05;
      if (isActive) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
      slide.lastActive = isActive;
    }
  });

  // Only update class lists on navigation menus if the active slide index actually shifts
  if (lastActiveIndex !== activeIndex) {
    lastActiveIndex = activeIndex;
    
    // Update Dots indicators
    elements.dots.forEach((dot, index) => {
      if (index === activeIndex) {
        dot.classList.add('active');
      } else {
        dot.classList.remove('active');
      }
    });
    
    // Update Top Navigation Menu highlights
    elements.navLinks.forEach(link => {
      const secIdx = parseInt(link.getAttribute('data-section'), 10);
      if (secIdx === activeIndex) {
        link.classList.add('active');
      } else {
        link.classList.remove('active');
      }
    });
  }
}

// Progressive background loader for non-critical frames
function loadRemainingFramesProgressively() {
  // Collect 0-based indices for all non-critical frames (frames 26 to 165 => index 25 to 164)
  const remainingIndices = [];
  for (let i = preloadLimit; i < totalFrames; i++) {
    if (!images[i]) {
      remainingIndices.push(i);
    }
  }
  
  const batchSize = 4;
  let currentIndex = 0;
  
  function loadNextBatch() {
    if (currentIndex >= remainingIndices.length) {
      return;
    }
    
    const batch = remainingIndices.slice(currentIndex, currentIndex + batchSize);
    currentIndex += batchSize;
    
    let batchLoadedCount = 0;
    
    batch.forEach(idx => {
      // If prioritize load already completed this index, skip
      if (images[idx]) {
        batchLoadedCount++;
        if (batchLoadedCount === batch.length) {
          triggerNext();
        }
        return;
      }
      
      const img = new Image();
      const frameNumber = idx + 1;
      const padNum = String(frameNumber).padStart(3, '0');
      
      img.src = `/frames/frame-${padNum}.jpg`;
      img.decode().then(() => {
        images[idx] = img;
        batchLoadedCount++;
        
        // Render immediately if user has scrolled here while we were loading
        checkAndRenderIfScrolling(idx);
        
        if (batchLoadedCount === batch.length) {
          triggerNext();
        }
      }).catch((err) => {
        console.warn(`Background frame failed to load/decode: /frames/frame-${padNum}.jpg`, err);
        batchLoadedCount++;
        if (batchLoadedCount === batch.length) {
          triggerNext();
        }
      });
    });
  }
  
  function triggerNext() {
    if (window.requestIdleCallback) {
      window.requestIdleCallback(() => loadNextBatch());
    } else {
      setTimeout(loadNextBatch, 30);
    }
  }
  
  triggerNext();
}

// On-Demand prioritized frame loading when user scrolls rapidly
const loadingActiveSet = new Set();

function prioritizeFrameLoad(targetIndex) {
  const roundedTarget = Math.floor(targetIndex);
  
  // Fetch a window around target (5 frames ahead & 5 frames behind)
  const halfWindow = 5;
  const start = Math.max(0, roundedTarget - halfWindow);
  const end = Math.min(totalFrames - 1, roundedTarget + halfWindow);
  
  for (let i = start; i <= end; i++) {
    const frameNumber = i + 1;
    if (!images[i] && !loadingActiveSet.has(frameNumber)) {
      loadingActiveSet.add(frameNumber);
      
      const img = new Image();
      const padNum = String(frameNumber).padStart(3, '0');
      
      img.src = `/frames/frame-${padNum}.jpg`;
      img.decode().then(() => {
        images[i] = img;
        loadingActiveSet.delete(frameNumber);
        checkAndRenderIfScrolling(i);
      }).catch(() => {
        loadingActiveSet.delete(frameNumber);
      });
    }
  }
}

// Helper to draw frame immediately if scroll is waiting on it
function checkAndRenderIfScrolling(idx) {
  if (idx === Math.floor(currentFrame)) {
    drawFrame(currentFrame);
  }
}

// Start preloading images immediately on script load
initPreloader();
