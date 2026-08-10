"use strict";

/* ============================================================
   PV TRACKER CALCULATOR - script.js
   Calculates support post spacing, pipe segment lengths,
   and connector positions for photovoltaic trackers.
   ============================================================ */

// ============================================================
// SECTION 1 - Configuration & Constants
// ============================================================

const CONFIG = {
    moduleWidth: 1303,       // Module width in mm
    dilation: 29,            // Gap between modules in mm
    modulesLeft: 24,         // Number of modules on left side
    modulesRight: 24,        // Number of modules on right side
    motorGap: 630,           // Wider gap at motor center (between innermost modules)
    pipeGapMotor: 140,       // Pipe gap at motor (70mm each side from center)
    standardPipeLength: 12000, // Standard pipe length in mm
    pipeGap: 10,             // Gap between consecutive pipes (connector sits here)
    connectorLength: 300,    // Connector length centered on pipe gap
    supportWidth: 250,       // Support post width in mm
    minSupportSpacing: 2600, // Minimum support post spacing in mm
    maxSupportSpacing: 6600, // Maximum support post spacing in mm
    maxPipeTypes: 3          // Maximum number of unique pipe length types
};

// Color palette for pipe length types
const PIPE_COLORS = [
    '#3b82f6', // blue
    '#10b981', // green
    '#f59e0b', // amber
    '#ef4444', // red
    '#8b5cf6'  // purple
];

// Legacy spacing type definitions (kept for label display only)
const SPACING_TYPES = {
    A: { multiplier: 5, label: 'A (duzy)' },
    B: { multiplier: 4, label: 'B (sredni)' },
    C: { multiplier: 2, label: 'C (maly/krawedz)' }
};

// ============================================================
// SECTION 2 - Module Position Calculator
// ============================================================

/**
 * Calculate module positions for one side of the tracker.
 * Position 0 = motor center. Positive = right, Negative = left.
 * @param {number} numModules - Number of modules on this side
 * @param {number} moduleWidth - Width of each module in mm
 * @param {number} dilation - Normal gap between modules in mm
 * @param {number} motorGap - Wider gap at motor center in mm
 * @param {string} side - 'left' or 'right'
 * @returns {Array} Array of module position objects
 */
function calculateModulePositions(numModules, moduleWidth, dilation, motorGap, side) {
    const modules = [];
    const direction = (side === 'right') ? 1 : -1;

    // First module starts at motorGap/2 from center
    // The inner edge of first module is at motorGap/2 from center
    const firstModuleInnerEdge = motorGap / 2;

    for (let i = 0; i < numModules; i++) {
        let innerEdge;
        if (i === 0) {
            innerEdge = firstModuleInnerEdge;
        } else {
            // Each subsequent module is separated by dilation from the previous
            innerEdge = firstModuleInnerEdge + i * (moduleWidth + dilation);
        }
        const outerEdge = innerEdge + moduleWidth;
        const center = innerEdge + moduleWidth / 2;

        modules.push({
            index: i,
            side: side,
            centerX: center * direction,
            leftEdge: (side === 'right') ? innerEdge : -outerEdge,
            rightEdge: (side === 'right') ? outerEdge : -innerEdge,
            innerEdge: innerEdge * direction,
            outerEdge: outerEdge * direction,
            absCenter: center,      // Absolute distance from center (always positive)
            absInnerEdge: innerEdge,
            absOuterEdge: outerEdge
        });
    }

    return modules;
}

// ============================================================
// SECTION 3 - Support Post Layout Algorithm
// ============================================================

/**
 * Round a value to the nearest multiple of 100.
 */
function roundTo100(value) {
    return Math.round(value / 100) * 100;
}

/**
 * Calculate all valid support spacings as multiples of raster within the range
 * defined by the nearest raster multiples to minSpacing and maxSpacing.
 * Min/max are treated as orientation values, not hard limits.
 * The algorithm finds the closest raster multiple to min (lower bound) and
 * the closest raster multiple to max (upper bound), then returns all multiples in between.
 *
 * Example: raster=1332, min=2600, max=6600
 *   Closest multiple to 2600: 2*1332=2664 (closer than 1*1332=1332)
 *   Closest multiple to 6600: 5*1332=6660 (closer than 4*1332=5328)
 *   Result: [2664, 3996, 5328, 6660]
 *
 * @param {number} raster - Module raster (width + dilation)
 * @param {number} [minSpacing] - Orientation minimum spacing (default: CONFIG.minSupportSpacing)
 * @param {number} [maxSpacing] - Orientation maximum spacing (default: CONFIG.maxSupportSpacing)
 * @returns {Array<number>} Sorted array of valid spacings (ascending), each a multiple of raster
 */
function getValidSpacings(raster, minSpacing, maxSpacing) {
    const min = minSpacing !== undefined ? minSpacing : CONFIG.minSupportSpacing;
    const max = maxSpacing !== undefined ? maxSpacing : CONFIG.maxSupportSpacing;
    const validSpacings = [];

    // Find the closest raster multiple to min (nearest n where n*raster is closest to min)
    const nMinFloor = Math.floor(min / raster);
    const nMinCeil = Math.ceil(min / raster);
    let nMin;
    if (nMinFloor < 1) {
        nMin = nMinCeil < 1 ? 1 : nMinCeil;
    } else {
        // Pick whichever is closer to min
        const distFloor = Math.abs(nMinFloor * raster - min);
        const distCeil = Math.abs(nMinCeil * raster - min);
        nMin = distFloor <= distCeil ? nMinFloor : nMinCeil;
        if (nMin < 1) nMin = 1;
    }

    // Find the closest raster multiple to max (nearest n where n*raster is closest to max)
    const nMaxFloor = Math.floor(max / raster);
    const nMaxCeil = Math.ceil(max / raster);
    let nMax;
    if (nMaxFloor < 1) {
        nMax = nMaxCeil < 1 ? 1 : nMaxCeil;
    } else {
        // Pick whichever is closer to max
        const distFloor = Math.abs(nMaxFloor * raster - max);
        const distCeil = Math.abs(nMaxCeil * raster - max);
        nMax = distFloor <= distCeil ? nMaxFloor : nMaxCeil;
        if (nMax < 1) nMax = 1;
    }

    // Ensure nMin <= nMax (swap if orientation values crossed)
    if (nMin > nMax) {
        const tmp = nMin;
        nMin = nMax;
        nMax = tmp;
    }

    for (let n = nMin; n <= nMax; n++) {
        validSpacings.push(n * raster);
    }
    return validSpacings;
}

/**
 * Legacy getSpacing function - kept for backward compatibility in summary display.
 * Now returns the raster multiple closest to the original type definition.
 * @param {string} type - Spacing type key (A, B, C)
 * @param {number} raster - Module raster (width + dilation)
 * @param {number} [minSpacing] - Minimum allowed spacing
 * @param {number} [maxSpacing] - Maximum allowed spacing
 */
function getSpacing(type, raster, minSpacing, maxSpacing) {
    const validSpacings = getValidSpacings(raster, minSpacing, maxSpacing);
    if (validSpacings.length === 0) return SPACING_TYPES[type].multiplier * raster;
    const target = SPACING_TYPES[type].multiplier * raster;
    // Find closest valid spacing to the target
    let closest = validSpacings[0];
    let minDist = Math.abs(target - closest);
    for (const s of validSpacings) {
        const dist = Math.abs(target - s);
        if (dist < minDist) {
            minDist = dist;
            closest = s;
        }
    }
    return closest;
}

/**
 * Find the nearest module center to a given position.
 * @param {number} absPosition - Absolute position from tracker center
 * @param {Array} modules - Array of module position objects for one side
 * @returns {object|null} Nearest module or null
 */
function findNearestModule(absPosition, modules) {
    let nearest = null;
    let minDist = Infinity;
    for (const mod of modules) {
        const dist = Math.abs(absPosition - mod.absCenter);
        if (dist < minDist) {
            minDist = dist;
            nearest = mod;
        }
    }
    return { module: nearest, distance: minDist };
}

/**
 * Calculate support post layout for one side.
 * Motor support is always at position 0.
 * Posts are placed working outward from motor, always on module centers.
 * Only spacings that are exact multiples of raster and within [min, max] are used.
 * @param {Array} modules - Module positions for this side (from calculateModulePositions)
 * @param {number} raster - Module raster (width + dilation)
 * @param {number} [minSpacing] - Minimum allowed support spacing
 * @param {number} [maxSpacing] - Maximum allowed support spacing
 * @returns {Array} Array of support post objects
 */
function calculateSupportPosts(modules, raster, minSpacing, maxSpacing) {
    if (modules.length === 0) return [];

    const numModules = modules.length;
    const lastModuleCenter = modules[numModules - 1].absCenter;

    // Get all valid spacings (multiples of raster within [min, max])
    const validSpacings = getValidSpacings(raster, minSpacing, maxSpacing);

    // If no valid spacings exist, return empty (warning will be shown by validation)
    if (validSpacings.length === 0) {
        return [];
    }

    // Sort valid spacings descending (prefer larger jumps for efficiency)
    const spacingsDesc = [...validSpacings].sort((a, b) => b - a);
    const spacingsAsc = [...validSpacings].sort((a, b) => a - b);
    const smallestSpacing = spacingsAsc[0];
    const largestSpacing = spacingsDesc[0];

    // Build a set of valid module center positions for quick lookup
    const moduleCenters = modules.map(m => m.absCenter);
    const moduleCenterSet = new Set(moduleCenters.map(c => Math.round(c)));

    // Use dynamic programming / BFS to find optimal path from 0 to lastModuleCenter
    // Each "step" is a valid spacing that lands on a module center.
    // Optimal = fewest posts (prefer larger spacings), with tie-breaking on uniformity.

    // Since module centers are at motorGap/2 + moduleWidth/2 + n * raster,
    // and spacings are multiples of raster, every post will land on a module center
    // as long as the first post lands on one. The first module center is at:
    const firstModuleCenter = modules[0].absCenter;

    // Module centers relative to first module: 0, raster, 2*raster, ...
    // From motor (pos=0), the first post must be at firstModuleCenter + k*raster for some k.
    // But firstModuleCenter = motorGap/2 + moduleWidth/2 which may not be a multiple of raster.
    // So we need to find which module centers are reachable from position 0 with valid spacings.

    // Actually, positions are absolute from center. Module i is at firstModuleCenter + i * raster.
    // A post at module i has absPosition = firstModuleCenter + i * raster.
    // Spacing from post at module i to post at module j (j > i) = (j - i) * raster.
    // For first post from motor (pos 0): spacing = firstModuleCenter + i * raster.
    // This must be in [min, max] range.

    // Strategy: work in module indices. Post positions correspond to module indices.
    // spacing between module index i and module index j = (j - i) * raster
    // For the first post from motor: distance = firstModuleCenter + moduleIndex * raster
    // For subsequent posts: distance = (moduleIndex_next - moduleIndex_prev) * raster

    // Valid "jumps" between modules = number of rasters = n, where n * raster is in validSpacings
    const validJumps = validSpacings.map(s => Math.round(s / raster));

    // For the first post from motor, the distance is firstModuleCenter + moduleIndex * raster.
    // The first spacing (motor to first post) is an edge spacing - it can be smaller than min.
    // We allow any module center that is within the valid spacing range OR smaller (edge case).
    const min = minSpacing !== undefined ? minSpacing : CONFIG.minSupportSpacing;
    const max = maxSpacing !== undefined ? maxSpacing : CONFIG.maxSupportSpacing;

    // Use the largest valid spacing as upper bound for first post distance
    const largestValidSpacing = validSpacings[validSpacings.length - 1];

    // Find valid first module indices - first post can be at any distance up to
    // the largest valid spacing. It's an edge post so it can be smaller than min.
    const validFirstIndices = [];
    for (let idx = 0; idx < numModules; idx++) {
        const dist = modules[idx].absCenter; // distance from motor (pos 0) to this module center
        if (dist > 0 && dist <= largestValidSpacing) {
            validFirstIndices.push(idx);
        }
    }

    // If no first post is reachable, try allowing the closest module as starting point
    if (validFirstIndices.length === 0) {
        // Find module closest to min spacing
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let idx = 0; idx < numModules; idx++) {
            const dist = modules[idx].absCenter;
            const deviation = Math.abs(dist - min);
            if (dist > 0 && deviation < bestDist) {
                bestDist = deviation;
                bestIdx = idx;
            }
        }
        validFirstIndices.push(bestIdx);
    }

    // BFS/DP: find path from motor to last module using valid jumps
    // State: current module index; goal: reach last module (index numModules - 1)
    // or get as close as possible.
    const targetIndex = numModules - 1;

    let bestPath = null;
    let bestScore = -Infinity;

    for (const startIdx of validFirstIndices) {
        // DFS with memoization to find best path from startIdx to targetIndex
        const path = findOptimalPath(startIdx, targetIndex, validJumps, numModules);
        if (path) {
            // Score: prefer fewer posts (larger spacings), then prefer reaching exactly targetIndex
            const reachesEnd = path[path.length - 1] === targetIndex;
            const numPosts = path.length;
            // Prefer paths that reach the end, with fewer posts
            const score = (reachesEnd ? 100000 : 0) - numPosts * 100 + startIdx;
            if (score > bestScore) {
                bestScore = score;
                bestPath = [startIdx, ...path];
            }
        }
    }

    // If no exact path found, use greedy approach
    if (!bestPath) {
        bestPath = greedyModulePath(validFirstIndices, targetIndex, validJumps, numModules);
    }

    // Convert module index path to support post objects
    const posts = [];
    if (bestPath && bestPath.length > 0) {
        let prevPos = 0; // motor position
        for (let i = 0; i < bestPath.length; i++) {
            const modIdx = bestPath[i];
            const absPos = modules[modIdx].absCenter;
            const spacing = absPos - prevPos;
            const jumpModules = i === 0 ? modIdx : (bestPath[i] - bestPath[i - 1]);
            const spacingType = `${jumpModules}r`; // label as number of rasters

            posts.push({
                position: absPos,
                absPosition: absPos,
                spacingFromPrevious: Math.round(spacing),
                spacingType: spacingType,
                nearestModuleIndex: modIdx,
                distanceToModule: 0 // Always exactly on module center
            });
            prevPos = absPos;
        }
    }

    return posts;
}

/**
 * Find optimal path from startIdx to targetIdx using valid jumps.
 * Uses BFS to find the path with fewest steps (largest spacing preference).
 * @param {number} startIdx - Starting module index
 * @param {number} targetIdx - Target module index (last module)
 * @param {Array<number>} validJumps - Array of valid jump sizes (in module indices)
 * @param {number} numModules - Total number of modules
 * @returns {Array<number>|null} Path of module indices (excluding start), or null if not found
 */
function findOptimalPath(startIdx, targetIdx, validJumps, numModules) {
    // BFS from startIdx - finds shortest path (fewest posts)
    // validJumps sorted descending to prefer larger jumps
    const jumpsDesc = [...validJumps].sort((a, b) => b - a);

    // Use BFS with queue
    const queue = [[startIdx, []]]; // [currentIdx, path]
    const visited = new Set();
    visited.add(startIdx);

    // Limit search depth to prevent excessive computation
    const maxDepth = 15;

    while (queue.length > 0) {
        const [currentIdx, path] = queue.shift();

        if (path.length >= maxDepth) continue;

        for (const jump of jumpsDesc) {
            const nextIdx = currentIdx + jump;
            if (nextIdx > numModules - 1) continue; // out of bounds
            if (visited.has(nextIdx)) continue;

            const newPath = [...path, nextIdx];

            if (nextIdx === targetIdx) {
                return newPath; // Found path to target
            }

            visited.add(nextIdx);
            queue.push([nextIdx, newPath]);
        }
    }

    // If we can't reach exactly targetIdx, find closest reachable
    // Try to find path to any module close to target
    for (let offset = 1; offset <= 3; offset++) {
        for (const delta of [-offset, offset]) {
            const altTarget = targetIdx + delta;
            if (altTarget < startIdx || altTarget >= numModules) continue;
            // Re-run BFS for alternate target
            const altQueue = [[startIdx, []]];
            const altVisited = new Set();
            altVisited.add(startIdx);

            while (altQueue.length > 0) {
                const [ci, cp] = altQueue.shift();
                if (cp.length >= maxDepth) continue;
                for (const jump of jumpsDesc) {
                    const ni = ci + jump;
                    if (ni > numModules - 1) continue;
                    if (altVisited.has(ni)) continue;
                    const np = [...cp, ni];
                    if (ni === altTarget) return np;
                    altVisited.add(ni);
                    altQueue.push([ni, np]);
                }
            }
        }
    }

    return null;
}

/**
 * Greedy fallback: pick largest valid jump at each step.
 * @param {Array<number>} validFirstIndices - Valid starting module indices
 * @param {number} targetIdx - Target module index
 * @param {Array<number>} validJumps - Valid jump sizes
 * @param {number} numModules - Total number of modules
 * @returns {Array<number>} Path of module indices
 */
function greedyModulePath(validFirstIndices, targetIdx, validJumps, numModules) {
    const jumpsDesc = [...validJumps].sort((a, b) => b - a);
    let bestPath = null;
    let bestEndDist = Infinity;

    for (const startIdx of validFirstIndices) {
        const path = [startIdx];
        let current = startIdx;

        for (let iter = 0; iter < 20; iter++) {
            if (current >= targetIdx) break;

            // Find the largest jump that doesn't overshoot
            let jumped = false;
            for (const jump of jumpsDesc) {
                const next = current + jump;
                if (next <= numModules - 1) {
                    path.push(next);
                    current = next;
                    jumped = true;
                    break;
                }
            }
            if (!jumped) break; // No valid jump available
        }

        const endDist = Math.abs(current - targetIdx);
        if (endDist < bestEndDist) {
            bestEndDist = endDist;
            bestPath = path;
        }
    }

    return bestPath;
}

// ============================================================
// SECTION 4 - Pipe Segment Layout
// ============================================================

/**
 * Check if a connector at a given position collides with any support post.
 * Only checks physical overlap between connector zone and support post zone.
 * Module edge proximity is NOT checked here - it was overly restrictive and
 * prevented valid pipe layouts from being achieved.
 *
 * Connector zone: connectorLength centered on position.
 * Support zone: supportWidth centered on post position.
 * @param {number} connectorCenter - Center position of connector (abs from tracker center)
 * @param {Array} supportPosts - Array of support post objects
 * @param {number} connectorLength - Length of connector
 * @param {number} supportWidth - Width of support post
 * @param {Array} modules - Module positions (kept for API compatibility, not used)
 * @returns {boolean} True if collision detected
 */
function checkConnectorCollision(connectorCenter, supportPosts, connectorLength, supportWidth, modules) {
    const connHalfLen = connectorLength / 2;
    const suppHalfWidth = supportWidth / 2;

    for (const post of supportPosts) {
        const postPos = post.absPosition || Math.abs(post.position);
        // Check overlap between connector zone and support zone
        const connStart = connectorCenter - connHalfLen;
        const connEnd = connectorCenter + connHalfLen;
        const postStart = postPos - suppHalfWidth;
        const postEnd = postPos + suppHalfWidth;

        if (connStart < postEnd && connEnd > postStart) {
            return true; // Collision with support!
        }
    }
    // Also check motor support at position 0
    const connStart = connectorCenter - connHalfLen;
    const connEnd = connectorCenter + connHalfLen;
    if (connStart < suppHalfWidth && connEnd > -suppHalfWidth) {
        return true;
    }

    return false;
}

/**
 * Calculate pipe segments for one side of the tracker using a TOP-DOWN planning approach.
 * Instead of laying pipes sequentially and reacting to collisions, this function:
 * 1. Calculates ideal pipe length = standardPipeLength
 * 2. Determines how many full pipes fit and what the last (cut) pipe length would be
 * 3. Finds valid connector positions (not colliding with support posts)
 * 4. Adjusts pipe lengths uniformly so all "full" pipes have the SAME corrected length
 * 5. Minimizes the number of unique pipe types (ideally: 1 full type + 1 cut type = 2 types)
 *
 * @param {Array} supportPosts - Support posts for this side
 * @param {Array} modules - Module positions for this side
 * @param {number} standardPipeLength - Maximum allowed / standard pipe length in mm
 * @param {number} pipeGap - Gap between pipes in mm
 * @param {number} connectorLength - Connector length in mm
 * @param {number} supportWidth - Support post width in mm
 * @param {number} pipeGapMotor - Pipe gap at motor in mm
 * @param {number} raster - Module raster (width + dilation)
 * @returns {object} { pipes: [...], connectors: [...] }
 */
function calculatePipeSegments(supportPosts, modules, standardPipeLength, pipeGap, connectorLength, supportWidth, pipeGapMotor, raster) {
    const pipes = [];
    const connectors = [];

    if (modules.length === 0) return { pipes, connectors };

    const lastModule = modules[modules.length - 1];
    const trackEnd = lastModule.absOuterEdge;
    const minOverhang = 100;
    const maxOverhang = 300;

    // Pipe starts at pipeGapMotor/2 from center
    const pipeStart = pipeGapMotor / 2;

    // Total length that pipes need to cover (including desired overhang)
    const targetEnd = trackEnd + 200; // 200mm overhang (middle of 100-300 range)
    const totalPipeLength = targetEnd - pipeStart;

    // If total is within one pipe, just use a single pipe
    if (totalPipeLength <= standardPipeLength) {
        let singleLength = roundTo100(totalPipeLength);
        let singleEnd = pipeStart + singleLength;
        let overhang = singleEnd - trackEnd;
        // Adjust to fit overhang constraint
        if (overhang < minOverhang) {
            singleLength += 100;
            singleEnd = pipeStart + singleLength;
        } else if (overhang > maxOverhang) {
            singleLength -= 100;
            singleEnd = pipeStart + singleLength;
        }
        // Ensure does not exceed max pipe length
        if (singleLength > standardPipeLength) {
            singleLength = standardPipeLength;
            singleEnd = pipeStart + singleLength;
        }
        pipes.push({
            index: 0,
            startX: pipeStart,
            endX: singleEnd,
            length: singleLength
        });
        return { pipes, connectors };
    }

    // Multiple pipes needed. Plan the layout to minimize unique types.
    // Strategy: try different uniform lengths for full pipes (from standardPipeLength downward)
    // and pick the one that:
    // (a) has no connector collisions with support posts
    // (b) produces the fewest unique pipe types (ideally all full pipes same length)

    const bestLayout = planOptimalPipeLayout(
        pipeStart, trackEnd, standardPipeLength, pipeGap,
        connectorLength, supportWidth, supportPosts, modules, raster
    );

    if (bestLayout) {
        return bestLayout;
    }

    // Fallback: sequential layout if planning fails (should rarely happen)
    return calculatePipeSegmentsFallback(
        supportPosts, modules, standardPipeLength, pipeGap,
        connectorLength, supportWidth, pipeGapMotor, raster
    );
}

/**
 * Plan the optimal pipe layout using a top-down approach.
 * Tries multiple uniform pipe lengths and selects the best collision-free configuration.
 *
 * @param {number} pipeStart - Starting position of first pipe
 * @param {number} trackEnd - Position of the outer edge of last module
 * @param {number} standardPipeLength - Maximum pipe length
 * @param {number} pipeGap - Gap between pipes
 * @param {number} connectorLength - Connector length
 * @param {number} supportWidth - Support post width
 * @param {Array} supportPosts - Support posts
 * @param {Array} modules - Module positions
 * @param {number} raster - Module raster
 * @returns {object|null} Best layout { pipes: [...], connectors: [...] } or null
 */
function planOptimalPipeLayout(pipeStart, trackEnd, standardPipeLength, pipeGap, connectorLength, supportWidth, supportPosts, modules, raster) {
    const minOverhang = 100;
    const maxOverhang = 300;
    const targetEnd = trackEnd + 200;
    const totalLength = targetEnd - pipeStart;

    // Calculate the number of full pipes at standard length
    // Each pipe except the last is followed by a pipeGap
    // totalLength = numFull * standardPipeLength + (numFull - 1) * pipeGap + lastPipeLength + (numFull > 0 ? pipeGap : 0)
    // Or more precisely: totalLength = N pipes with (N-1) gaps between them

    // Try different numbers of pipes to find optimal config
    const minPipes = Math.max(1, Math.ceil(totalLength / (standardPipeLength + pipeGap)));
    const maxPipes = Math.min(Math.ceil(totalLength / 1000), minPipes + 5); // limit search space

    let bestResult = null;
    let bestScore = -Infinity; // higher is better

    for (let numPipes = minPipes; numPipes <= Math.min(maxPipes, 20); numPipes++) {
        // For N pipes, there are (N-1) gaps
        const totalGaps = (numPipes - 1) * pipeGap;
        const availableForPipes = totalLength - totalGaps;

        if (availableForPipes <= 0) continue;

        // Strategy A: All pipes same length (ideal case - 1 unique type)
        const uniformLength = roundTo100(availableForPipes / numPipes);
        if (uniformLength > 0 && uniformLength <= standardPipeLength) {
            const resultA = tryUniformLayout(numPipes, uniformLength, pipeStart, trackEnd,
                pipeGap, connectorLength, supportWidth, supportPosts, modules, standardPipeLength);
            if (resultA) {
                const score = scoreLayout(resultA, standardPipeLength);
                if (score > bestScore) {
                    bestScore = score;
                    bestResult = resultA;
                }
            }
        }

        // Strategy B: (N-1) full pipes at standard length + 1 shorter last pipe (2 unique types)
        if (numPipes >= 2) {
            const fullPipesLength = (numPipes - 1) * standardPipeLength + (numPipes - 2) * pipeGap;
            const lastPipeStart = pipeStart + fullPipesLength + pipeGap;
            const lastPipeLength = roundTo100(targetEnd - lastPipeStart);

            if (lastPipeLength > 0 && lastPipeLength <= standardPipeLength) {
                const resultB = tryMixedLayout(numPipes - 1, standardPipeLength, lastPipeLength,
                    pipeStart, trackEnd, pipeGap, connectorLength, supportWidth, supportPosts, modules, standardPipeLength);
                if (resultB) {
                    const score = scoreLayout(resultB, standardPipeLength);
                    if (score > bestScore) {
                        bestScore = score;
                        bestResult = resultB;
                    }
                }
            }
        }

        // Strategy C: (N-1) adjusted-length pipes + 1 last pipe
        // Try adjusting the full pipe length in 100mm steps to avoid collisions
        for (let adj = -10; adj <= 10; adj++) {
            const trialLength = standardPipeLength + adj * 100;
            if (trialLength < 1000 || trialLength > standardPipeLength) continue;
            if (adj === 0) continue; // Already tried as standard in Strategy B

            if (numPipes >= 2) {
                const fullPipesLength = (numPipes - 1) * trialLength + (numPipes - 2) * pipeGap;
                const lastStart = pipeStart + fullPipesLength + pipeGap;
                let lastLen = roundTo100(targetEnd - lastStart);

                if (lastLen <= 0 || lastLen > standardPipeLength) continue;

                const resultC = tryMixedLayout(numPipes - 1, trialLength, lastLen,
                    pipeStart, trackEnd, pipeGap, connectorLength, supportWidth, supportPosts, modules, standardPipeLength);
                if (resultC) {
                    const score = scoreLayout(resultC, standardPipeLength);
                    if (score > bestScore) {
                        bestScore = score;
                        bestResult = resultC;
                    }
                }
            }
        }

        // Strategy D: All full pipes at an adjusted length (1 unique type)
        for (let adj = -10; adj <= 10; adj++) {
            if (adj === 0) continue; // Already tried as uniform
            const trialLength = roundTo100(availableForPipes / numPipes) + adj * 100;
            if (trialLength < 1000 || trialLength > standardPipeLength) continue;

            const resultD = tryUniformLayout(numPipes, trialLength, pipeStart, trackEnd,
                pipeGap, connectorLength, supportWidth, supportPosts, modules, standardPipeLength);
            if (resultD) {
                const score = scoreLayout(resultD, standardPipeLength);
                if (score > bestScore) {
                    bestScore = score;
                    bestResult = resultD;
                }
            }
        }
    }

    return bestResult;
}

/**
 * Try a layout where ALL pipes have the same length.
 * Returns the layout if all connectors are collision-free, null otherwise.
 */
function tryUniformLayout(numPipes, pipeLength, pipeStart, trackEnd, pipeGap, connectorLength, supportWidth, supportPosts, modules, standardPipeLength) {
    const minOverhang = 100;
    const maxOverhang = 300;
    const pipes = [];
    const connectors = [];
    let currentStart = pipeStart;

    for (let i = 0; i < numPipes; i++) {
        const pipeEnd = currentStart + pipeLength;
        pipes.push({
            index: i,
            startX: currentStart,
            endX: pipeEnd,
            length: pipeLength
        });

        if (i < numPipes - 1) {
            const connCenter = pipeEnd + pipeGap / 2;
            if (checkConnectorCollision(connCenter, supportPosts, connectorLength, supportWidth, modules)) {
                return null; // Collision - this uniform length doesn't work
            }
            connectors.push({
                index: connectors.length,
                position: connCenter,
                betweenPipes: [i, i + 1]
            });
            currentStart = pipeEnd + pipeGap;
        }
    }

    // Check overhang of last pipe
    const lastPipe = pipes[pipes.length - 1];
    const overhang = lastPipe.endX - trackEnd;
    if (overhang < minOverhang - 50 || overhang > maxOverhang + 100) {
        return null; // Overhang out of acceptable range
    }

    // Check no pipe exceeds standard length
    if (pipeLength > standardPipeLength) return null;

    return { pipes, connectors };
}

/**
 * Try a layout with N full-length pipes followed by one different-length last pipe.
 * Returns the layout if all connectors are collision-free, null otherwise.
 */
function tryMixedLayout(numFullPipes, fullLength, lastLength, pipeStart, trackEnd, pipeGap, connectorLength, supportWidth, supportPosts, modules, standardPipeLength) {
    const minOverhang = 100;
    const maxOverhang = 300;
    const pipes = [];
    const connectors = [];
    let currentStart = pipeStart;

    // Lay full-length pipes
    for (let i = 0; i < numFullPipes; i++) {
        const pipeEnd = currentStart + fullLength;
        pipes.push({
            index: i,
            startX: currentStart,
            endX: pipeEnd,
            length: fullLength
        });

        const connCenter = pipeEnd + pipeGap / 2;
        if (checkConnectorCollision(connCenter, supportPosts, connectorLength, supportWidth, modules)) {
            return null; // Collision
        }
        connectors.push({
            index: connectors.length,
            position: connCenter,
            betweenPipes: [i, i + 1]
        });
        currentStart = pipeEnd + pipeGap;
    }

    // Lay last pipe - try to adjust its length for valid overhang
    let bestLastLen = lastLength;
    let bestOverhangDiff = Infinity;

    for (let adj = -5; adj <= 5; adj++) {
        const tryLen = lastLength + adj * 100;
        if (tryLen <= 0 || tryLen > standardPipeLength) continue;
        const tryEnd = currentStart + tryLen;
        const tryOverhang = tryEnd - trackEnd;
        if (tryOverhang >= minOverhang && tryOverhang <= maxOverhang) {
            const diff = Math.abs(tryOverhang - 200); // prefer 200mm overhang
            if (diff < bestOverhangDiff) {
                bestOverhangDiff = diff;
                bestLastLen = tryLen;
            }
        }
    }

    const lastEnd = currentStart + bestLastLen;
    const overhang = lastEnd - trackEnd;

    // Allow slightly relaxed overhang for better type minimization
    if (overhang < minOverhang - 50 || overhang > maxOverhang + 100) {
        return null;
    }

    if (bestLastLen > standardPipeLength) return null;

    pipes.push({
        index: numFullPipes,
        startX: currentStart,
        endX: lastEnd,
        length: bestLastLen
    });

    // If lastLength equals fullLength, even better - only 1 type!
    return { pipes, connectors };
}

/**
 * Score a pipe layout. Higher score = better.
 * Prefers: fewer unique types, fewer total pipes (longer pipes), valid overhang.
 */
function scoreLayout(layout, standardPipeLength) {
    const { pipes } = layout;
    if (pipes.length === 0) return -Infinity;

    const uniqueTypes = new Set(pipes.map(p => p.length)).size;

    // Base score: fewer unique types is very important
    let score = 10000 - uniqueTypes * 2000;

    // Strong preference for fewer pipes (= longer individual pipes)
    // This is the key metric: using more material efficiently
    score -= pipes.length * 500;

    // Bonus for pipes being close to standard length (prefer long pipes)
    for (const pipe of pipes) {
        score += (pipe.length / standardPipeLength) * 200;
    }

    return score;
}

/**
 * Fallback sequential pipe layout (old algorithm, simplified).
 * Used only when the planning approach cannot find a valid layout.
 */
function calculatePipeSegmentsFallback(supportPosts, modules, standardPipeLength, pipeGap, connectorLength, supportWidth, pipeGapMotor, raster) {
    const pipes = [];
    const connectors = [];

    if (modules.length === 0) return { pipes, connectors };

    const lastModule = modules[modules.length - 1];
    const trackEnd = lastModule.absOuterEdge;
    const minOverhang = 100;
    const maxOverhang = 300;

    let pipeStart = pipeGapMotor / 2;
    let pipeIndex = 0;

    while (pipeStart < trackEnd + minOverhang) {
        let pipeEnd = pipeStart + standardPipeLength;

        if (pipeEnd >= trackEnd + minOverhang) {
            // Last pipe
            const desiredEnd = trackEnd + 200;
            pipeEnd = desiredEnd;
            if (pipeEnd - pipeStart > standardPipeLength) {
                pipeEnd = pipeStart + standardPipeLength;
            }
            let roundedLength = roundTo100(pipeEnd - pipeStart);
            let roundedEnd = pipeStart + roundedLength;
            let overhang = roundedEnd - trackEnd;
            if (overhang < minOverhang || overhang > maxOverhang) {
                const altLength = overhang < minOverhang ? roundedLength + 100 : roundedLength - 100;
                const altEnd = pipeStart + altLength;
                const altOverhang = altEnd - trackEnd;
                if (altOverhang >= minOverhang && altOverhang <= maxOverhang && altLength > 0 && altLength <= standardPipeLength) {
                    roundedLength = altLength;
                    roundedEnd = altEnd;
                }
            }
            pipes.push({ index: pipeIndex, startX: pipeStart, endX: roundedEnd, length: roundedLength });
            break;
        }

        let roundedLength = roundTo100(pipeEnd - pipeStart);
        pipeEnd = pipeStart + roundedLength;
        let connectorCenter = pipeEnd + pipeGap / 2;
        let collisionUnresolved = false;

        if (checkConnectorCollision(connectorCenter, supportPosts, connectorLength, supportWidth, modules)) {
            let adjusted = false;
            for (let adj = 1; adj <= 30; adj++) {
                const shorterLength = roundedLength - adj * 100;
                const shorterEnd = pipeStart + shorterLength;
                const shorterConnCenter = shorterEnd + pipeGap / 2;
                if (shorterLength >= 1000 && !checkConnectorCollision(shorterConnCenter, supportPosts, connectorLength, supportWidth, modules)) {
                    pipeEnd = shorterEnd;
                    roundedLength = shorterLength;
                    connectorCenter = shorterConnCenter;
                    adjusted = true;
                    break;
                }
                const longerLength = roundedLength + adj * 100;
                if (longerLength <= standardPipeLength) {
                    const longerEnd = pipeStart + longerLength;
                    const longerConnCenter = longerEnd + pipeGap / 2;
                    if (!checkConnectorCollision(longerConnCenter, supportPosts, connectorLength, supportWidth, modules)) {
                        pipeEnd = longerEnd;
                        roundedLength = longerLength;
                        connectorCenter = longerConnCenter;
                        adjusted = true;
                        break;
                    }
                }
            }
            if (!adjusted) collisionUnresolved = true;
        }

        pipes.push({ index: pipeIndex, startX: pipeStart, endX: pipeEnd, length: roundedLength, collisionUnresolved });
        connectors.push({ index: connectors.length, position: connectorCenter, betweenPipes: [pipeIndex, pipeIndex + 1], collisionUnresolved });
        pipeStart = pipeEnd + pipeGap;
        pipeIndex++;
        if (pipeIndex > 20) break;
    }

    return { pipes, connectors };
}

/**
 * Global pipe length unification algorithm.
 * After initial layout is complete for both sides, this function tries to
 * reduce the number of unique pipe length types to at most maxPipeTypes.
 *
 * Strategy:
 * 1. Collect all pipe lengths from both sides.
 * 2. Identify "target" lengths by clustering and picking the most common per cluster.
 * 3. For each pipe not matching a target, try adjusting it (within +/-300mm, in 100mm steps)
 *    to match one of the target lengths, verifying no connector collisions are introduced.
 * 4. After adjusting a pipe, cascade the change to subsequent pipes (shift their start positions).
 * 5. Repeat until convergence or the max types limit is achieved.
 *
 * @param {object} pipeLayout - { pipes: [...], connectors: [...] }
 * @param {Array} supportPosts - Support posts for this side
 * @param {Array} modules - Module positions for this side
 * @param {Array} targetLengths - Array of preferred target lengths (sorted by frequency)
 * @param {number} pipeGap - Gap between pipes
 * @param {number} connectorLength - Connector length
 * @param {number} supportWidth - Support post width
 * @param {number} standardPipeLength - Maximum allowed pipe length
 * @returns {object} Updated pipeLayout with unified lengths
 */
function unifyPipeLengths(pipeLayout, supportPosts, modules, targetLengths, pipeGap, connectorLength, supportWidth, standardPipeLength) {
    const pipes = pipeLayout.pipes;
    const connectors = pipeLayout.connectors;

    if (pipes.length === 0 || targetLengths.length === 0) return pipeLayout;

    const lastModule = modules[modules.length - 1];
    const trackEnd = lastModule.absOuterEdge;
    const minOverhang = 100;
    const maxOverhang = 300;

    // Multiple passes for iterative convergence
    for (let pass = 0; pass < 3; pass++) {
        let changed = false;

        // Try to unify each pipe to a target length
        for (let pipeIdx = 0; pipeIdx < pipes.length; pipeIdx++) {
            const pipe = pipes[pipeIdx];
            const currentLength = pipe.length;

            // Skip if already matches a target
            if (targetLengths.includes(currentLength)) continue;

            // Find all candidate target lengths within +/-500mm tolerance, sorted by closeness
            const candidates = targetLengths
                .filter(t => Math.abs(t - currentLength) <= 500 && t <= standardPipeLength && t >= 1000)
                .sort((a, b) => Math.abs(a - currentLength) - Math.abs(b - currentLength));

            if (candidates.length === 0) continue;

            const isLastPipe = (pipeIdx === pipes.length - 1);

            let unified = false;
            for (const candidate of candidates) {
                if (isLastPipe) {
                    // For last pipe: check overhang constraint
                    const newEnd = pipe.startX + candidate;
                    const newOverhang = newEnd - trackEnd;
                    if (newOverhang >= minOverhang && newOverhang <= maxOverhang) {
                        pipe.length = candidate;
                        pipe.endX = newEnd;
                        unified = true;
                        changed = true;
                        break;
                    }
                } else {
                    // For non-last pipes: check connector collision after adjustment
                    const newEnd = pipe.startX + candidate;
                    const newConnCenter = newEnd + pipeGap / 2;

                    if (!checkConnectorCollision(newConnCenter, supportPosts, connectorLength, supportWidth, modules)) {
                        // Check that the cascade won't break last pipe overhang
                        const oldEnd = pipe.endX;
                        const shift = newEnd - oldEnd;

                        // Verify last pipe overhang after cascade
                        const lastPipe = pipes[pipes.length - 1];
                        const newLastEnd = lastPipe.endX + shift;
                        const lastOverhang = newLastEnd - trackEnd;

                        if (lastOverhang >= minOverhang && lastOverhang <= maxOverhang) {
                            // Also verify all subsequent connectors won't collide after cascade
                            let cascadeValid = true;
                            for (let j = pipeIdx + 1; j < connectors.length; j++) {
                                const newConnPos = connectors[j].position + shift;
                                if (checkConnectorCollision(newConnPos, supportPosts, connectorLength, supportWidth, modules)) {
                                    cascadeValid = false;
                                    break;
                                }
                            }

                            if (cascadeValid) {
                                // Apply the change and cascade
                                pipe.length = candidate;
                                pipe.endX = newEnd;

                                if (connectors[pipeIdx]) {
                                    connectors[pipeIdx].position = newConnCenter;
                                }

                                // Cascade: shift all subsequent pipes
                                if (Math.abs(shift) > 0) {
                                    for (let j = pipeIdx + 1; j < pipes.length; j++) {
                                        pipes[j].startX += shift;
                                        pipes[j].endX += shift;
                                    }
                                    for (let j = pipeIdx + 1; j < connectors.length; j++) {
                                        connectors[j].position += shift;
                                    }
                                }

                                unified = true;
                                changed = true;
                                break;
                            }
                        }
                    }
                }
            }
        }

        if (!changed) break; // No progress, stop iterating
    }

    // Verify no collisions were introduced
    for (let i = 0; i < connectors.length; i++) {
        if (checkConnectorCollision(connectors[i].position, supportPosts, connectorLength, supportWidth, modules)) {
            connectors[i].collisionUnresolved = true;
        }
    }

    return { pipes, connectors };
}

/**
 * Determine target pipe lengths by clustering all lengths and selecting
 * the best representatives, limited to maxPipeTypes.
 * Uses wider tolerance (300mm) for grouping similar lengths.
 * For each cluster, tries all member lengths as potential representatives
 * and picks the one that maximizes successful unification.
 *
 * @param {Array} allPipes - Array of all pipe objects from both sides
 * @param {number} maxTypes - Maximum number of unique pipe length types
 * @returns {Array} Array of target lengths, sorted by frequency (most common first)
 */
function determineTargetLengths(allPipes, maxTypes) {
    if (allPipes.length === 0) return [];

    // Count frequency of each length
    const freqMap = {};
    for (const pipe of allPipes) {
        freqMap[pipe.length] = (freqMap[pipe.length] || 0) + 1;
    }

    // Get unique lengths sorted by frequency (descending), then by length (descending)
    const uniqueLengths = Object.keys(freqMap).map(Number).sort((a, b) => {
        const freqDiff = freqMap[b] - freqMap[a];
        if (freqDiff !== 0) return freqDiff;
        return b - a; // prefer longer pipes on tie
    });

    if (uniqueLengths.length <= maxTypes) {
        return uniqueLengths;
    }

    // Cluster lengths within 300mm tolerance, starting with most frequent
    const clusters = [];
    const assigned = new Set();

    for (const len of uniqueLengths) {
        if (assigned.has(len)) continue;

        // Start a new cluster with this length as representative
        const cluster = { representative: len, members: [len], totalCount: freqMap[len] };

        // Find other lengths within 300mm that haven't been assigned yet
        for (const otherLen of uniqueLengths) {
            if (otherLen === len || assigned.has(otherLen)) continue;
            if (Math.abs(otherLen - len) <= 500) {
                cluster.members.push(otherLen);
                cluster.totalCount += freqMap[otherLen];
                assigned.add(otherLen);
            }
        }

        assigned.add(len);
        clusters.push(cluster);
    }

    // Sort clusters by total count (descending) - prefer most-used groups
    clusters.sort((a, b) => b.totalCount - a.totalCount);

    // Take up to maxTypes clusters
    // For each selected cluster, consider all member lengths as potential representatives
    // Pick the member that covers the most pipes (i.e., most frequent in the cluster)
    const targets = [];
    for (let i = 0; i < Math.min(maxTypes, clusters.length); i++) {
        const cluster = clusters[i];
        // Sort members by frequency descending, then by how many other members they're close to
        const membersByFreq = [...cluster.members].sort((a, b) => {
            const freqDiff = (freqMap[b] || 0) - (freqMap[a] || 0);
            if (freqDiff !== 0) return freqDiff;
            // On tie, prefer the length that is reachable by more other members within 500mm
            const aReach = cluster.members.filter(m => Math.abs(m - a) <= 500).length;
            const bReach = cluster.members.filter(m => Math.abs(m - b) <= 500).length;
            return bReach - aReach;
        });
        targets.push(membersByFreq[0]);
    }

    return targets;
}

/**
 * Generate multiple candidate target length sets for the optimizer to try.
 * For each cluster with multiple members, generates combinations using different
 * members as the representative. This allows the optimizer to find the best
 * representative that avoids connector collisions.
 *
 * @param {Array} allPipes - Array of all pipe objects from both sides
 * @param {number} maxTypes - Maximum number of unique pipe length types
 * @returns {Array<Array>} Array of candidate target length arrays to try
 */
function determineTargetLengthCandidates(allPipes, maxTypes) {
    if (allPipes.length === 0) return [[]];

    // Count frequency of each length
    const freqMap = {};
    for (const pipe of allPipes) {
        freqMap[pipe.length] = (freqMap[pipe.length] || 0) + 1;
    }

    const uniqueLengths = Object.keys(freqMap).map(Number).sort((a, b) => {
        const freqDiff = freqMap[b] - freqMap[a];
        if (freqDiff !== 0) return freqDiff;
        return b - a;
    });

    if (uniqueLengths.length <= maxTypes) {
        return [uniqueLengths];
    }

    // Cluster lengths within 300mm tolerance
    const clusters = [];
    const assigned = new Set();

    for (const len of uniqueLengths) {
        if (assigned.has(len)) continue;
        const cluster = { members: [len], totalCount: freqMap[len] };
        for (const otherLen of uniqueLengths) {
            if (otherLen === len || assigned.has(otherLen)) continue;
            if (Math.abs(otherLen - len) <= 500) {
                cluster.members.push(otherLen);
                cluster.totalCount += freqMap[otherLen];
                assigned.add(otherLen);
            }
        }
        assigned.add(len);
        clusters.push(cluster);
    }

    // Sort clusters by total count descending
    clusters.sort((a, b) => b.totalCount - a.totalCount);

    // Select top maxTypes clusters
    const selectedClusters = clusters.slice(0, Math.min(maxTypes, clusters.length));

    // Generate candidate combinations: for each cluster, try each member as representative
    // Limit total combinations to prevent excessive computation
    const maxCombinations = 8;
    const candidates = [];

    // Start with the default (most frequent member per cluster)
    const defaultTargets = selectedClusters.map(c => {
        const sorted = [...c.members].sort((a, b) => (freqMap[b] || 0) - (freqMap[a] || 0));
        return sorted[0];
    });
    candidates.push(defaultTargets);

    // For each cluster that has multiple members, try alternative representatives
    for (let ci = 0; ci < selectedClusters.length; ci++) {
        const cluster = selectedClusters[ci];
        if (cluster.members.length <= 1) continue;

        for (let mi = 1; mi < cluster.members.length && candidates.length < maxCombinations; mi++) {
            const altTargets = [...defaultTargets];
            altTargets[ci] = cluster.members[mi];
            candidates.push(altTargets);
        }
    }

    return candidates;
}

// ============================================================
// SECTION 5 - Pipe Length Optimization
// ============================================================

/**
 * Optimize pipe lengths across all tracker variants.
 * Group similar lengths together to minimize unique pipe types.
 * @param {Array} allPipeSegments - Array of pipe segment arrays from all variants/sides
 * @returns {Array} Optimized pipe catalog: [{length, count, usage}]
 */
function optimizePipeLengths(allPipeSegments) {
    // Collect all pipe lengths
    const allLengths = [];
    for (const segments of allPipeSegments) {
        for (const pipe of segments) {
            allLengths.push(pipe.length);
        }
    }

    if (allLengths.length === 0) return [];

    // Sort lengths
    allLengths.sort((a, b) => a - b);

    // Cluster pipe lengths - since all pipes are now multiples of 100mm,
    // use exact match (0 tolerance) for clustering
    const clusters = [];
    let currentCluster = [allLengths[0]];

    for (let i = 1; i < allLengths.length; i++) {
        if (allLengths[i] === currentCluster[0]) {
            currentCluster.push(allLengths[i]);
        } else {
            clusters.push([...currentCluster]);
            currentCluster = [allLengths[i]];
        }
    }
    clusters.push(currentCluster);

    // For each cluster, show actual lengths and count
    const catalog = [];
    for (const cluster of clusters) {
        // Use the most common value, or the longest if all unique
        const lengthCounts = {};
        for (const len of cluster) {
            lengthCounts[len] = (lengthCounts[len] || 0) + 1;
        }
        // Sort by count descending, then by length descending
        const sorted = Object.entries(lengthCounts).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
        // Show all actual lengths in the cluster
        const uniqueInCluster = [...new Set(cluster)].sort((a, b) => a - b);
        const lengthsStr = uniqueInCluster.join(', ');
        catalog.push({
            length: parseInt(sorted[0][0]), // Representative: most common length
            actualLengths: uniqueInCluster,
            count: cluster.length,
            usage: `${cluster.length}x segmentow (${lengthsStr}mm)`
        });
    }

    return catalog;
}

/**
 * Cross-variant pipe length unification.
 * Groups similar pipe lengths (within 200mm) across all variants/sides
 * and recommends universal pipe types to reduce the total number of unique lengths.
 * @param {Array} allPipeSegments - Array of pipe segment arrays from all variants/sides
 * @returns {Array} Recommended universal lengths: [{length, count, sources}]
 */
function unifyAcrossVariants(allPipeSegments) {
    // 1. Collect all pipe lengths with their source info
    const allLengths = [];
    for (let segIdx = 0; segIdx < allPipeSegments.length; segIdx++) {
        for (const pipe of allPipeSegments[segIdx]) {
            allLengths.push(pipe.length);
        }
    }

    if (allLengths.length === 0) return [];

    // 2. Get unique lengths sorted ascending
    const uniqueLengths = [...new Set(allLengths)].sort((a, b) => a - b);

    if (uniqueLengths.length <= 1) {
        return [{
            recommendedLength: uniqueLengths[0],
            originalLengths: uniqueLengths,
            count: allLengths.length
        }];
    }

    // 3. Group lengths within 200mm of each other (cluster by proximity)
    const groups = [];
    let currentGroup = [uniqueLengths[0]];

    for (let i = 1; i < uniqueLengths.length; i++) {
        // Compare with the first element in the current group (anchor)
        if (uniqueLengths[i] - currentGroup[0] <= 200) {
            currentGroup.push(uniqueLengths[i]);
        } else {
            groups.push([...currentGroup]);
            currentGroup = [uniqueLengths[i]];
        }
    }
    groups.push(currentGroup);

    // 4. For each group, determine the recommended universal length
    const recommendations = [];
    for (const group of groups) {
        // Count occurrences of each length in the group across all segments
        const lengthCounts = {};
        for (const len of group) {
            lengthCounts[len] = 0;
        }
        for (const len of allLengths) {
            if (lengthCounts[len] !== undefined) {
                lengthCounts[len]++;
            }
        }

        // Pick the most common length; if tied, pick the longest
        let recommendedLength = group[group.length - 1]; // default: longest
        let maxCount = 0;
        for (const len of group) {
            if (lengthCounts[len] > maxCount ||
                (lengthCounts[len] === maxCount && len > recommendedLength)) {
                maxCount = lengthCounts[len];
                recommendedLength = len;
            }
        }

        // Total count of pipes that could use this recommended length
        let totalCount = 0;
        for (const len of group) {
            totalCount += lengthCounts[len];
        }

        recommendations.push({
            recommendedLength: recommendedLength,
            originalLengths: group,
            count: totalCount
        });
    }

    return recommendations;
}

// ============================================================
// SECTION 6 - Validation Engine
// ============================================================

/**
 * Validate the complete layout and return warnings/errors.
 * @param {Array} modules - All module positions
 * @param {Array} supportPosts - All support posts
 * @param {object} pipeLayout - Pipe layout result
 * @param {number} raster - Module raster
 * @param {number} connectorLength - Connector length
 * @param {number} supportWidth - Support width
 * @returns {Array} Array of {type: 'error'|'warning'|'info', message}
 */
function validateLayout(modules, supportPosts, pipeLayout, raster, connectorLength, supportWidth, minSpacing, maxSpacing, standardPipeLength) {
    const messages = [];

    if (modules.length === 0) {
        messages.push({ type: 'error', message: 'Brak modulow do obliczenia.' });
        return messages;
    }

    const tolerance = raster / 3;

    // Check if valid spacings exist
    const validSpacings = getValidSpacings(raster, minSpacing, maxSpacing);
    if (validSpacings.length === 0) {
        messages.push({
            type: 'error',
            message: `Zaden wielokrotnosc rastra (${raster}mm) nie jest dostepna w zakresie orientacyjnym [${minSpacing}mm, ${maxSpacing}mm]. Nie mozna rozmiesic slupkow na srodkach modulow. Zmien zakres min/max lub parametry modulu.`
        });
        return messages;
    }

    // Check support posts land on module centers (should always be 0 with new algorithm)
    for (const post of supportPosts) {
        if (post.distanceToModule > tolerance) {
            messages.push({
                type: 'warning',
                message: `Slupek na pozycji ${Math.round(post.absPosition)}mm jest ${Math.round(post.distanceToModule)}mm od najblizszego srodka modulu (tolerancja: ${Math.round(tolerance)}mm).`
            });
        }
    }

    // Check support spacings are valid multiples of raster within [min, max]
    const validSpacingSet = new Set(validSpacings.map(s => Math.round(s)));
    for (let postIdx = 0; postIdx < supportPosts.length; postIdx++) {
        const post = supportPosts[postIdx];
        const spacing = Math.round(post.spacingFromPrevious);
        if (!validSpacingSet.has(spacing)) {
            // Check if it's the first or last post (edge spacings can be smaller)
            const isFirstPost = postIdx === 0;
            const isLastPost = postIdx === supportPosts.length - 1;
            if (isFirstPost) {
                // First post distance from motor may not be an exact raster multiple
                // because it includes the motorGap/2 + moduleWidth/2 offset
                // This is acceptable as long as it lands on a module center
                if (post.distanceToModule > tolerance) {
                    messages.push({
                        type: 'warning',
                        message: `Pierwszy slupek na pozycji ${Math.round(post.absPosition)}mm - rozstaw ${spacing}mm od motora nie jest standardowa wielokrotnoscia rastra, ale slupek jest na srodku modulu.`
                    });
                }
            } else if (isLastPost && spacing < validSpacings[0]) {
                // Last post spacing can be smaller than min (edge spacing) - acceptable
                // Only warn if it's not on a module center
                if (post.distanceToModule > tolerance) {
                    messages.push({
                        type: 'warning',
                        message: `Ostatni slupek na pozycji ${Math.round(post.absPosition)}mm - rozstaw ${spacing}mm jest mniejszy niz min, ale slupek nie jest dokladnie na srodku modulu.`
                    });
                }
            } else {
                messages.push({
                    type: 'warning',
                    message: `Slupek na pozycji ${Math.round(post.absPosition)}mm ma rozstaw ${spacing}mm, ktory nie jest wielokrotnoscia rastra w zakresie orientacyjnym [${minSpacing}, ${maxSpacing}]mm.`
                });
            }
        }
    }

    // Check connector-support collisions
    if (pipeLayout && pipeLayout.connectors) {
        for (const conn of pipeLayout.connectors) {
            if (conn.collisionUnresolved) {
                messages.push({
                    type: 'error',
                    message: `Zlaczka na pozycji ${Math.round(conn.position)}mm - nie udalo sie uniknac kolizji ze slupkiem! Wszystkie proby dostosowania wyczerpane.`
                });
            } else if (checkConnectorCollision(conn.position, supportPosts, connectorLength, supportWidth, modules)) {
                messages.push({
                    type: 'error',
                    message: `Zlaczka na pozycji ${Math.round(conn.position)}mm koliduje ze slupkiem lub jest zbyt blisko krawedzi modulu!`
                });
            }
        }
    }

    // Check last pipe overhang
    if (pipeLayout && pipeLayout.pipes && pipeLayout.pipes.length > 0) {
        const lastPipe = pipeLayout.pipes[pipeLayout.pipes.length - 1];
        const lastModule = modules[modules.length - 1];
        const overhang = lastPipe.endX - lastModule.absOuterEdge;

        if (overhang < 100) {
            messages.push({
                type: 'warning',
                message: `Ostatnia rura wystaje tylko ${Math.round(overhang)}mm za ostatni modul (wymagane: 100-300mm).`
            });
        } else if (overhang > 300) {
            messages.push({
                type: 'warning',
                message: `Ostatnia rura wystaje ${Math.round(overhang)}mm za ostatni modul (zalecane: 100-300mm).`
            });
        }

        // Check no pipe exceeds standard length
        for (const pipe of pipeLayout.pipes) {
            const maxLen = standardPipeLength || CONFIG.standardPipeLength;
            if (pipe.length > maxLen + 10) {
                messages.push({
                    type: 'error',
                    message: `Rura #${pipe.index + 1} (${pipe.length}mm) przekracza standardowa dlugosc ${maxLen}mm!`
                });
            }
        }
    }

    // Info messages
    if (messages.length === 0) {
        messages.push({ type: 'info', message: 'Wszystkie ograniczenia spelnione. Uklad prawidlowy.' });
    }

    return messages;
}

// ============================================================
// SECTION 7 - Canvas Visualization
// ============================================================

/** Canvas state for zoom/pan */
const canvasState = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    isDragging: false,
    lastMouseX: 0,
    lastMouseY: 0,
    pixelsPerMm: 0.05 // Initial scale: 1 pixel = 20mm
};

/**
 * Draw the full tracker visualization on the canvas.
 * @param {object} results - Calculation results from runCalculation()
 */
function drawVisualization(results) {
    const canvas = document.getElementById('trackerCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Set canvas size to container
    const container = canvas.parentElement;
    canvas.width = container.clientWidth * 2; // HiDPI
    canvas.height = container.clientHeight * 2;
    ctx.scale(2, 2); // HiDPI scaling

    const W = container.clientWidth;
    const H = container.clientHeight;

    // Clear
    ctx.clearRect(0, 0, W, H);

    if (!results) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Kliknij "Oblicz" aby wygenerowac wizualizacje', W / 2, H / 2);
        return;
    }

    // Apply transform (zoom + pan)
    ctx.save();
    ctx.translate(canvasState.offsetX + W / 2, canvasState.offsetY + H / 2);
    ctx.scale(canvasState.scale, canvasState.scale);

    const ppm = canvasState.pixelsPerMm; // pixels per mm at base scale

    // Draw dimensions
    const allModules = [...(results.modulesLeft || []), ...(results.modulesRight || [])];

    // Y positions for different elements (in pixels)
    const moduleY = -30;
    const moduleHeight = 40;
    const supportY = moduleY + moduleHeight + 5;
    const supportHeight = 15;
    const pipeY = supportY + supportHeight + 10;
    const pipeHeight = 10;
    const connectorY = pipeY - 3;
    const connectorHeight = pipeHeight + 6;

    // Draw modules
    ctx.fillStyle = '#bfdbfe'; // light blue
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 0.5;

    for (const mod of allModules) {
        const x = mod.leftEdge * ppm;
        const w = (mod.rightEdge - mod.leftEdge) * ppm;
        ctx.fillRect(x, moduleY, w, moduleHeight);
        ctx.strokeRect(x, moduleY, w, moduleHeight);
    }

    // Draw motor center marker
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-3, moduleY - 15, 6, moduleHeight + supportHeight + 40);
    ctx.fillStyle = '#1e293b';
    ctx.font = `${Math.max(8, 10 / canvasState.scale)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('MOTOR', 0, moduleY - 20);

    // Draw support posts (motor support at 0 + others)
    ctx.fillStyle = '#374151'; // dark gray
    // Motor support
    const motorSuppW = results.supportWidth * ppm;
    ctx.fillRect(-motorSuppW / 2, supportY, motorSuppW, supportHeight);

    // Left side supports
    if (results.supportPostsLeft) {
        for (const post of results.supportPostsLeft) {
            const x = -post.absPosition * ppm - motorSuppW / 2;
            ctx.fillRect(x, supportY, motorSuppW, supportHeight);
        }
    }

    // Right side supports
    if (results.supportPostsRight) {
        for (const post of results.supportPostsRight) {
            const x = post.absPosition * ppm - motorSuppW / 2;
            ctx.fillRect(x, supportY, motorSuppW, supportHeight);
        }
    }

    // Draw pipes with color coding
    const pipeLengthTypes = results.pipeLengthTypes || [];

    function getPipeColor(length) {
        for (let i = 0; i < pipeLengthTypes.length; i++) {
            if (length === pipeLengthTypes[i]) {
                return PIPE_COLORS[i % PIPE_COLORS.length];
            }
        }
        return PIPE_COLORS[0];
    }

    // Right side pipes
    if (results.pipeLayoutRight && results.pipeLayoutRight.pipes) {
        for (const pipe of results.pipeLayoutRight.pipes) {
            ctx.fillStyle = getPipeColor(pipe.length);
            const x = pipe.startX * ppm;
            const w = (pipe.endX - pipe.startX) * ppm;
            ctx.fillRect(x, pipeY, w, pipeHeight);
        }
    }

    // Left side pipes
    if (results.pipeLayoutLeft && results.pipeLayoutLeft.pipes) {
        for (const pipe of results.pipeLayoutLeft.pipes) {
            ctx.fillStyle = getPipeColor(pipe.length);
            const x = -pipe.endX * ppm;
            const w = (pipe.endX - pipe.startX) * ppm;
            ctx.fillRect(x, pipeY, w, pipeHeight);
        }
    }

    // Draw connectors
    ctx.fillStyle = '#f97316'; // orange
    if (results.pipeLayoutRight && results.pipeLayoutRight.connectors) {
        for (const conn of results.pipeLayoutRight.connectors) {
            const connW = results.connectorLength * ppm;
            const x = conn.position * ppm - connW / 2;
            ctx.fillRect(x, connectorY, connW, connectorHeight);
        }
    }
    if (results.pipeLayoutLeft && results.pipeLayoutLeft.connectors) {
        for (const conn of results.pipeLayoutLeft.connectors) {
            const connW = results.connectorLength * ppm;
            const x = -conn.position * ppm - connW / 2;
            ctx.fillRect(x, connectorY, connW, connectorHeight);
        }
    }

    // Draw dimension annotations for supports
    ctx.fillStyle = '#6b7280';
    ctx.font = `${Math.max(6, 8 / canvasState.scale)}px sans-serif`;
    ctx.textAlign = 'center';

    if (results.supportPostsRight) {
        let prevPos = 0;
        for (const post of results.supportPostsRight) {
            const midX = ((prevPos + post.absPosition) / 2) * ppm;
            ctx.fillText(`${post.spacingFromPrevious}`, midX, supportY + supportHeight + 12);
            prevPos = post.absPosition;
        }
    }

    if (results.supportPostsLeft) {
        let prevPos = 0;
        for (const post of results.supportPostsLeft) {
            const midX = -((prevPos + post.absPosition) / 2) * ppm;
            ctx.fillText(`${post.spacingFromPrevious}`, midX, supportY + supportHeight + 12);
            prevPos = post.absPosition;
        }
    }

    // Scale indicator
    ctx.restore();

    // Draw scale bar in bottom-left
    ctx.fillStyle = '#1e293b';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'left';
    const scaleBarMm = 5000; // 5m reference
    const scaleBarPx = scaleBarMm * ppm * canvasState.scale;
    const barX = 20;
    const barY = H - 20;
    ctx.fillRect(barX, barY, scaleBarPx, 2);
    ctx.fillRect(barX, barY - 4, 1, 8);
    ctx.fillRect(barX + scaleBarPx, barY - 4, 1, 8);
    ctx.fillText(`${scaleBarMm / 1000}m`, barX + scaleBarPx / 2 - 10, barY - 8);

    // Legend
    ctx.font = '9px sans-serif';
    let legendY = 15;
    ctx.fillStyle = '#bfdbfe';
    ctx.fillRect(W - 130, legendY, 12, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillText('Moduly', W - 112, legendY + 8);
    legendY += 14;
    ctx.fillStyle = '#374151';
    ctx.fillRect(W - 130, legendY, 12, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillText('Slupki', W - 112, legendY + 8);
    legendY += 14;
    ctx.fillStyle = '#f97316';
    ctx.fillRect(W - 130, legendY, 12, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillText('Zlaczki', W - 112, legendY + 8);
    legendY += 14;
    for (let i = 0; i < Math.min(pipeLengthTypes.length, 5); i++) {
        ctx.fillStyle = PIPE_COLORS[i];
        ctx.fillRect(W - 130, legendY, 12, 8);
        ctx.fillStyle = '#1e293b';
        ctx.fillText(`Rura ${pipeLengthTypes[i]}mm`, W - 112, legendY + 8);
        legendY += 14;
    }
}

/**
 * Initialize canvas event listeners for zoom and pan.
 */
function initCanvasControls() {
    const canvas = document.getElementById('trackerCanvas');
    if (!canvas) return;

    // Mouse wheel zoom
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        canvasState.scale *= zoomFactor;
        canvasState.scale = Math.max(0.1, Math.min(10, canvasState.scale));
        drawVisualization(lastResults);
    });

    // Mouse drag pan
    canvas.addEventListener('mousedown', (e) => {
        canvasState.isDragging = true;
        canvasState.lastMouseX = e.clientX;
        canvasState.lastMouseY = e.clientY;
    });

    canvas.addEventListener('mousemove', (e) => {
        if (!canvasState.isDragging) return;
        const dx = e.clientX - canvasState.lastMouseX;
        const dy = e.clientY - canvasState.lastMouseY;
        canvasState.offsetX += dx;
        canvasState.offsetY += dy;
        canvasState.lastMouseX = e.clientX;
        canvasState.lastMouseY = e.clientY;
        drawVisualization(lastResults);
    });

    canvas.addEventListener('mouseup', () => {
        canvasState.isDragging = false;
    });

    canvas.addEventListener('mouseleave', () => {
        canvasState.isDragging = false;
    });

    // Reset view button
    const resetBtn = document.getElementById('resetViewBtn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            canvasState.scale = 1;
            canvasState.offsetX = 0;
            canvasState.offsetY = 0;
            drawVisualization(lastResults);
        });
    }
}

// ============================================================
// SECTION 8 - UI Controller
// ============================================================

/** Store last calculation results for redraw */
let lastResults = null;

/** Store tracker variants for pipe optimization */
let variants = [];

/**
 * Read all input values from the form.
 * @returns {object} Parameter values
 */
function readInputs() {
    function parseVal(id, defaultVal) {
        const val = parseInt(document.getElementById(id).value);
        return isNaN(val) ? defaultVal : val;
    }
    return {
        moduleWidth: parseVal('moduleWidth', CONFIG.moduleWidth),
        dilation: parseVal('dilation', CONFIG.dilation),
        modulesLeft: parseVal('modulesLeft', CONFIG.modulesLeft),
        modulesRight: parseVal('modulesRight', CONFIG.modulesRight),
        motorGap: parseVal('motorGap', CONFIG.motorGap),
        pipeGapMotor: parseVal('pipeGapMotor', CONFIG.pipeGapMotor),
        standardPipeLength: parseVal('standardPipeLength', CONFIG.standardPipeLength),
        pipeGap: parseVal('pipeGap', CONFIG.pipeGap),
        connectorLength: parseVal('connectorLength', CONFIG.connectorLength),
        supportWidth: parseVal('supportWidth', CONFIG.supportWidth),
        minSupportSpacing: parseVal('minSupportSpacing', CONFIG.minSupportSpacing),
        maxSupportSpacing: parseVal('maxSupportSpacing', CONFIG.maxSupportSpacing),
        maxPipeTypes: parseVal('maxPipeTypes', CONFIG.maxPipeTypes)
    };
}

/**
 * Run the full calculation pipeline.
 * @param {object} params - Input parameters
 * @returns {object} Complete calculation results
 */
function runCalculation(params) {
    const raster = params.moduleWidth + params.dilation;

    // Calculate module positions for both sides
    const modulesRight = calculateModulePositions(
        params.modulesRight, params.moduleWidth, params.dilation, params.motorGap, 'right'
    );
    const modulesLeft = calculateModulePositions(
        params.modulesLeft, params.moduleWidth, params.dilation, params.motorGap, 'left'
    );

    // Calculate support post layout for both sides
    const supportPostsRight = calculateSupportPosts(modulesRight, raster, params.minSupportSpacing, params.maxSupportSpacing);
    const supportPostsLeft = calculateSupportPosts(modulesLeft, raster, params.minSupportSpacing, params.maxSupportSpacing);

    // Calculate pipe segments for both sides
    const pipeLayoutRight = calculatePipeSegments(
        supportPostsRight, modulesRight,
        params.standardPipeLength, params.pipeGap,
        params.connectorLength, params.supportWidth,
        params.pipeGapMotor, raster
    );
    const pipeLayoutLeft = calculatePipeSegments(
        supportPostsLeft, modulesLeft,
        params.standardPipeLength, params.pipeGap,
        params.connectorLength, params.supportWidth,
        params.pipeGapMotor, raster
    );

    // Global pipe length unification: since the new algorithm already plans layouts
    // to minimize types, we perform a lighter unification pass that tries to make
    // the left and right sides use the same pipe types.
    const allPipesBeforeUnify = [...pipeLayoutRight.pipes, ...pipeLayoutLeft.pipes];
    const uniqueBeforeUnify = new Set(allPipesBeforeUnify.map(p => p.length)).size;

    let bestFinalRight = pipeLayoutRight;
    let bestFinalLeft = pipeLayoutLeft;
    let bestUniqueCount = uniqueBeforeUnify;

    // Only run unification if we have more unique types than allowed
    if (uniqueBeforeUnify > params.maxPipeTypes) {
        const targetCandidates = determineTargetLengthCandidates(allPipesBeforeUnify, params.maxPipeTypes);

        for (const targetLengths of targetCandidates) {
            // Deep-copy pipe layouts to try this target set without mutating
            const tryRight = {
                pipes: pipeLayoutRight.pipes.map(p => ({...p})),
                connectors: pipeLayoutRight.connectors.map(c => ({...c}))
            };
            const tryLeft = {
                pipes: pipeLayoutLeft.pipes.map(p => ({...p})),
                connectors: pipeLayoutLeft.connectors.map(c => ({...c}))
            };

            // Apply unification with this target set
            const unifiedRight = unifyPipeLengths(
                tryRight, supportPostsRight, modulesRight,
                targetLengths, params.pipeGap, params.connectorLength,
                params.supportWidth, params.standardPipeLength
            );
            const unifiedLeft = unifyPipeLengths(
                tryLeft, supportPostsLeft, modulesLeft,
                targetLengths, params.pipeGap, params.connectorLength,
                params.supportWidth, params.standardPipeLength
            );

            // Second pass with updated targets
            const allPipesAfterFirst = [...unifiedRight.pipes, ...unifiedLeft.pipes];
            const targetLengths2 = determineTargetLengths(allPipesAfterFirst, params.maxPipeTypes);

            const finalRight = unifyPipeLengths(
                unifiedRight, supportPostsRight, modulesRight,
                targetLengths2, params.pipeGap, params.connectorLength,
                params.supportWidth, params.standardPipeLength
            );
            const finalLeft = unifyPipeLengths(
                unifiedLeft, supportPostsLeft, modulesLeft,
                targetLengths2, params.pipeGap, params.connectorLength,
                params.supportWidth, params.standardPipeLength
            );

            const allFinal = [...finalRight.pipes, ...finalLeft.pipes];
            const uniqueCount = new Set(allFinal.map(p => p.length)).size;

            if (uniqueCount < bestUniqueCount) {
                bestUniqueCount = uniqueCount;
                bestFinalRight = finalRight;
                bestFinalLeft = finalLeft;
            }

            // If we already achieved the target, no need to try more
            if (bestUniqueCount <= params.maxPipeTypes) break;
        }
    }

    // Collect all unique pipe lengths for color coding
    const allPipes = [...bestFinalRight.pipes, ...bestFinalLeft.pipes];
    const uniqueLengths = [...new Set(allPipes.map(p => p.length))].sort((a, b) => a - b);
    // Since all pipes are now multiples of 100mm, use exact match for type grouping
    const pipeLengthTypes = [...uniqueLengths];

    // Validate
    const warningsRight = validateLayout(modulesRight, supportPostsRight, bestFinalRight, raster, params.connectorLength, params.supportWidth, params.minSupportSpacing, params.maxSupportSpacing, params.standardPipeLength);
    const warningsLeft = validateLayout(modulesLeft, supportPostsLeft, bestFinalLeft, raster, params.connectorLength, params.supportWidth, params.minSupportSpacing, params.maxSupportSpacing, params.standardPipeLength);

    // Combine
    const allWarnings = [
        ...warningsRight.map(w => ({ ...w, message: `[Prawa] ${w.message}` })),
        ...warningsLeft.map(w => ({ ...w, message: `[Lewa] ${w.message}` }))
    ];

    // Add pipe types info message
    const pipeTypesAchieved = pipeLengthTypes.length;
    const pipeTypesTarget = params.maxPipeTypes;
    if (pipeTypesAchieved <= pipeTypesTarget) {
        allWarnings.push({
            type: 'info',
            message: `Typy rur: ${pipeTypesAchieved} (cel: max ${pipeTypesTarget}) - OK`
        });
    } else {
        allWarnings.push({
            type: 'warning',
            message: `Typy rur: ${pipeTypesAchieved} (cel: max ${pipeTypesTarget}) - nie udalo sie osiagnac celu. Sprobuj zmienic parametry.`
        });
    }

    return {
        params,
        raster,
        modulesRight,
        modulesLeft,
        supportPostsRight,
        supportPostsLeft,
        pipeLayoutRight: bestFinalRight,
        pipeLayoutLeft: bestFinalLeft,
        pipeLengthTypes,
        warnings: allWarnings,
        supportWidth: params.supportWidth,
        connectorLength: params.connectorLength
    };
}

/**
 * Main calculation trigger - reads inputs, runs calc, updates UI.
 */
function calculate() {
    const params = readInputs();
    lastResults = runCalculation(params);

    // Update visualization
    drawVisualization(lastResults);

    // Update BOM tables
    generateBOM(lastResults);

    // Show warnings
    displayWarnings(lastResults.warnings);

    // Run optimization across all variants
    runOptimization(lastResults);
}

/**
 * Display validation warnings.
 */
function displayWarnings(warnings) {
    const section = document.getElementById('warningsSection');
    const list = document.getElementById('warningsList');
    if (!section || !list) return;

    list.innerHTML = '';
    if (warnings.length === 0) {
        section.style.display = 'none';
        return;
    }

    section.style.display = 'block';
    for (const w of warnings) {
        const div = document.createElement('div');
        div.className = `warning-item ${w.type}`;
        div.textContent = w.message;
        list.appendChild(div);
    }
}

/**
 * Add a tracker variant for pipe optimization.
 */
function addVariant() {
    const params = readInputs();
    const raster = params.moduleWidth + params.dilation;
    variants.push({
        id: variants.length + 1,
        modulesLeft: params.modulesLeft,
        modulesRight: params.modulesRight,
        moduleWidth: params.moduleWidth,
        dilation: params.dilation,
        raster: raster
    });
    renderVariantList();
    runOptimization(lastResults);
}

/**
 * Remove a tracker variant.
 */
function removeVariant(index) {
    variants.splice(index, 1);
    // Re-number
    variants.forEach((v, i) => v.id = i + 1);
    renderVariantList();
    runOptimization(lastResults);
}

/**
 * Render the variant list in the sidebar.
 */
function renderVariantList() {
    const container = document.getElementById('variantList');
    if (!container) return;
    container.innerHTML = '';

    for (let i = 0; i < variants.length; i++) {
        const v = variants[i];
        const div = document.createElement('div');
        div.className = 'variant-item';
        div.innerHTML = `
            <span class="variant-info">W${v.id}: ${v.modulesLeft}L + ${v.modulesRight}R (${v.moduleWidth}+${v.dilation}mm)</span>
            <button class="btn-remove" data-index="${i}">&times;</button>
        `;
        container.appendChild(div);
    }

    // Attach remove handlers
    container.querySelectorAll('.btn-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            removeVariant(parseInt(e.target.dataset.index));
        });
    });
}

/**
 * Run pipe optimization across current results + all variants.
 */
function runOptimization(currentResults) {
    const allPipeSegments = [];

    // Current calculation pipes
    if (currentResults) {
        if (currentResults.pipeLayoutRight) allPipeSegments.push(currentResults.pipeLayoutRight.pipes);
        if (currentResults.pipeLayoutLeft) allPipeSegments.push(currentResults.pipeLayoutLeft.pipes);
    }

    // Variant pipes
    for (const v of variants) {
        const params = {
            ...readInputs(),
            modulesLeft: v.modulesLeft,
            modulesRight: v.modulesRight,
            moduleWidth: v.moduleWidth,
            dilation: v.dilation
        };
        const result = runCalculation(params);
        if (result.pipeLayoutRight) allPipeSegments.push(result.pipeLayoutRight.pipes);
        if (result.pipeLayoutLeft) allPipeSegments.push(result.pipeLayoutLeft.pipes);
    }

    const optimized = optimizePipeLengths(allPipeSegments);

    // Cross-variant unification: find recommended universal pipe types
    const universalTypes = unifyAcrossVariants(allPipeSegments);

    renderOptimizationTable(optimized, universalTypes);
}

/**
 * Debounce utility.
 */
function debounce(fn, delay) {
    let timer;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

/**
 * Initialize UI event listeners.
 */
function initUI() {
    // Calculate button
    const calcBtn = document.getElementById('calculateBtn');
    if (calcBtn) {
        calcBtn.addEventListener('click', calculate);
    }

    // Add variant button
    const addVarBtn = document.getElementById('addVariantBtn');
    if (addVarBtn) {
        addVarBtn.addEventListener('click', addVariant);
    }

    // Auto-calculate on input change (debounced)
    const debouncedCalc = debounce(calculate, 500);
    const inputs = document.querySelectorAll('.input-panel input[type="number"]');
    inputs.forEach(input => {
        input.addEventListener('input', debouncedCalc);
    });

    // Initialize canvas controls
    initCanvasControls();

    // Handle window resize
    window.addEventListener('resize', debounce(() => {
        if (lastResults) drawVisualization(lastResults);
    }, 200));

    // Initial calculation
    calculate();
}

// ============================================================
// SECTION 9 - BOM Generator
// ============================================================

/**
 * Generate and render all BOM tables.
 * @param {object} results - Calculation results
 */
function generateBOM(results) {
    if (!results) return;
    renderSupportTable(results);
    renderPipeTable(results);
    renderConnectorTable(results);
    renderSummaryTable(results);
}

/**
 * Render support post schedule table.
 */
function renderSupportTable(results) {
    const tbody = document.querySelector('#supportTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let rowNum = 1;

    // Motor support
    const motorRow = document.createElement('tr');
    motorRow.innerHTML = `<td>${rowNum++}</td><td>Srodek</td><td>0</td><td>-</td><td>Motor</td><td>-</td>`;
    tbody.appendChild(motorRow);

    // Right side
    if (results.supportPostsRight) {
        for (const post of results.supportPostsRight) {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${rowNum++}</td><td>Prawa</td><td>${Math.round(post.absPosition)}</td><td>${post.spacingFromPrevious}</td><td>${post.spacingType}</td><td>#${post.nearestModuleIndex + 1}</td>`;
            tbody.appendChild(row);
        }
    }

    // Left side
    if (results.supportPostsLeft) {
        for (const post of results.supportPostsLeft) {
            const row = document.createElement('tr');
            row.innerHTML = `<td>${rowNum++}</td><td>Lewa</td><td>${Math.round(post.absPosition)}</td><td>${post.spacingFromPrevious}</td><td>${post.spacingType}</td><td>#${post.nearestModuleIndex + 1}</td>`;
            tbody.appendChild(row);
        }
    }
}

/**
 * Render pipe segments table.
 */
function renderPipeTable(results) {
    const tbody = document.querySelector('#pipeTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let rowNum = 1;
    const pipeLengthTypes = results.pipeLengthTypes || [];

    function getTypeClass(length) {
        for (let i = 0; i < pipeLengthTypes.length; i++) {
            if (length === pipeLengthTypes[i]) {
                return `pipe-type-${i + 1}`;
            }
        }
        return '';
    }

    // Right side pipes
    if (results.pipeLayoutRight && results.pipeLayoutRight.pipes) {
        for (const pipe of results.pipeLayoutRight.pipes) {
            const typeClass = getTypeClass(pipe.length);
            const row = document.createElement('tr');
            row.innerHTML = `<td>${rowNum++}</td><td>Prawa</td><td>${Math.round(pipe.startX)}</td><td>${Math.round(pipe.endX)}</td><td class="${typeClass}">${pipe.length}</td><td class="${typeClass}">${pipe.length}mm</td>`;
            tbody.appendChild(row);
        }
    }

    // Left side pipes
    if (results.pipeLayoutLeft && results.pipeLayoutLeft.pipes) {
        for (const pipe of results.pipeLayoutLeft.pipes) {
            const typeClass = getTypeClass(pipe.length);
            const row = document.createElement('tr');
            row.innerHTML = `<td>${rowNum++}</td><td>Lewa</td><td>${Math.round(pipe.startX)}</td><td>${Math.round(pipe.endX)}</td><td class="${typeClass}">${pipe.length}</td><td class="${typeClass}">${pipe.length}mm</td>`;
            tbody.appendChild(row);
        }
    }
}

/**
 * Render connector positions table.
 */
function renderConnectorTable(results) {
    const tbody = document.querySelector('#connectorTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let rowNum = 1;

    // Right side connectors
    if (results.pipeLayoutRight && results.pipeLayoutRight.connectors) {
        for (const conn of results.pipeLayoutRight.connectors) {
            const { module: nearMod } = findNearestModule(conn.position, results.modulesRight);
            const row = document.createElement('tr');
            row.innerHTML = `<td>${rowNum++}</td><td>Prawa</td><td>${Math.round(conn.position)}</td><td>Modul #${nearMod ? nearMod.index + 1 : '?'}</td>`;
            tbody.appendChild(row);
        }
    }

    // Left side connectors
    if (results.pipeLayoutLeft && results.pipeLayoutLeft.connectors) {
        for (const conn of results.pipeLayoutLeft.connectors) {
            const { module: nearMod } = findNearestModule(conn.position, results.modulesLeft);
            const row = document.createElement('tr');
            row.innerHTML = `<td>${rowNum++}</td><td>Lewa</td><td>${Math.round(conn.position)}</td><td>Modul #${nearMod ? nearMod.index + 1 : '?'}</td>`;
            tbody.appendChild(row);
        }
    }
}

/**
 * Render summary table.
 */
function renderSummaryTable(results) {
    const tbody = document.querySelector('#summaryTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const raster = results.raster;
    const totalModules = results.params.modulesLeft + results.params.modulesRight;
    const totalSupports = 1 + (results.supportPostsRight ? results.supportPostsRight.length : 0) + (results.supportPostsLeft ? results.supportPostsLeft.length : 0);
    const totalPipes = (results.pipeLayoutRight ? results.pipeLayoutRight.pipes.length : 0) + (results.pipeLayoutLeft ? results.pipeLayoutLeft.pipes.length : 0);
    const totalConnectors = (results.pipeLayoutRight ? results.pipeLayoutRight.connectors.length : 0) + (results.pipeLayoutLeft ? results.pipeLayoutLeft.connectors.length : 0);

    // Total tracker length
    const lastModRight = results.modulesRight.length > 0 ? results.modulesRight[results.modulesRight.length - 1].absOuterEdge : 0;
    const lastModLeft = results.modulesLeft.length > 0 ? results.modulesLeft[results.modulesLeft.length - 1].absOuterEdge : 0;
    const totalLength = lastModRight + lastModLeft;

    const rows = [
        ['Raster modulu', `${raster} mm`],
        ['Calkowita liczba modulow', `${totalModules}`],
        ['Dlugosc calkowita trackera', `${Math.round(totalLength)} mm (${(totalLength / 1000).toFixed(1)} m)`],
        ['Liczba slupkow', `${totalSupports}`],
        ['Liczba rur', `${totalPipes}`],
        ['Liczba zlaczek', `${totalConnectors}`],
        ['Unikalne dlugosci rur', `${results.pipeLengthTypes.length} (cel: max ${results.params.maxPipeTypes})${results.pipeLengthTypes.length <= results.params.maxPipeTypes ? ' ✓' : ' ✗ przekroczono!'}`],
        ['Typy dlugosci rur', `${results.pipeLengthTypes.map(t => t + 'mm').join(', ')}`],
        ['Min. rozstaw podpor (orientacyjny)', `${results.params.minSupportSpacing} mm`],
        ['Max. rozstaw podpor (orientacyjny)', `${results.params.maxSupportSpacing} mm`],
        ['Dopuszczalne rozstawy', `${getValidSpacings(raster, results.params.minSupportSpacing, results.params.maxSupportSpacing).map(s => s + 'mm (' + Math.round(s / raster) + 'r)').join(', ') || 'BRAK - zmien zakres!'}`]
    ];

    for (const [param, value] of rows) {
        const row = document.createElement('tr');
        row.innerHTML = `<td>${param}</td><td>${value}</td>`;
        tbody.appendChild(row);
    }
}

/**
 * Render optimization table.
 */
function renderOptimizationTable(catalog, universalTypes) {
    const tbody = document.querySelector('#optimizationTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (catalog.length === 0) {
        const row = document.createElement('tr');
        row.innerHTML = '<td colspan="3">Brak danych - uruchom obliczenia</td>';
        tbody.appendChild(row);
        renderUniversalTypesTable([]);
        return;
    }

    for (const item of catalog) {
        const row = document.createElement('tr');
        row.innerHTML = `<td>${item.length}</td><td>${item.count}</td><td>${item.usage}</td>`;
        tbody.appendChild(row);
    }

    // Render universal types section
    renderUniversalTypesTable(universalTypes || []);
}

/**
 * Render cross-variant universal pipe types recommendation table.
 * Shows recommended universal pipe types that reduce the total number of unique lengths.
 */
function renderUniversalTypesTable(universalTypes) {
    let container = document.getElementById('universalTypesSection');
    if (!container) {
        // Create the section dynamically after the optimization table
        const optTable = document.getElementById('optimizationTable');
        if (!optTable) return;
        container = document.createElement('div');
        container.id = 'universalTypesSection';
        container.className = 'table-block';
        container.innerHTML = `
            <h3>Rekomendowane uniwersalne typy rur</h3>
            <p class="universal-types-info">Unifikacja dlugosci pomiedzy wariantami - grupy rur o podobnych dlugosciach (roznica do 200mm) zredukowane do jednego typu.</p>
            <table id="universalTypesTable">
                <thead>
                    <tr>
                        <th>Rekomendowana dlugosc (mm)</th>
                        <th>Zastepuje dlugosci (mm)</th>
                        <th>Laczna ilosc</th>
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
        `;
        optTable.parentElement.appendChild(container);
    }

    const tbody = container.querySelector('#universalTypesTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (!universalTypes || universalTypes.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'block';

    // Only show if unification actually reduces types (at least one group has more than one length)
    const hasUnification = universalTypes.some(u => u.originalLengths.length > 1);

    for (const utype of universalTypes) {
        const row = document.createElement('tr');
        const originalStr = utype.originalLengths.join(', ');
        const isUnified = utype.originalLengths.length > 1;
        const unifiedClass = isUnified ? ' class="unified-highlight"' : '';
        row.innerHTML = `<td${unifiedClass}>${utype.recommendedLength}</td><td>${originalStr}</td><td>${utype.count}</td>`;
        tbody.appendChild(row);
    }

    // Add summary row showing total reduction
    const totalOriginalTypes = universalTypes.reduce((sum, u) => sum + u.originalLengths.length, 0);
    const totalRecommendedTypes = universalTypes.length;
    if (totalOriginalTypes > totalRecommendedTypes) {
        const summaryRow = document.createElement('tr');
        summaryRow.className = 'summary-row';
        summaryRow.innerHTML = `<td colspan="3"><strong>Redukcja: ${totalOriginalTypes} typow &rarr; ${totalRecommendedTypes} uniwersalnych typow</strong></td>`;
        tbody.appendChild(summaryRow);
    }
}

// ============================================================
// INITIALIZATION
// ============================================================

document.addEventListener('DOMContentLoaded', initUI);
