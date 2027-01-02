/*jshint browser: true */
/*jshint -W097 */
/*jshint -W117 */
/*jshint -W061 */

"use strict";

/** Lights */
const LIGHT_COLORS = {

    standard: new Float32Array([0.90, 0.90, 0.81]),
    standard2: new Float32Array([0.88, 0.86, 0.78]),
    standardDimmed: new Float32Array([0.8, 0.8, 0.7]),
    standardSoft: new Float32Array([0.80, 0.78, 0.70]),             // Slightly softer, subtle warm tint
    standardMuted: new Float32Array([0.72, 0.70, 0.63]),            // More muted and calm
    standardDim: new Float32Array([0.64, 0.62, 0.56]),              // Dimmer, gentle ambiance
    standardFaint: new Float32Array([0.56, 0.54, 0.49]),            // Very faint, subtle background tone
    standardVeryFaint: new Float32Array([0.48, 0.46, 0.42]),        // softer, calmer, gently dimmed
    standardUltraFaint: new Float32Array([0.40, 0.38, 0.35]),       // extremely subdued, subtle background
    standardRedish: new Float32Array([0.95, 0.88, 0.80]),
    standardYellow: new Float32Array([0.88, 0.83, 0.65]),           // Slightly yellow-tinted, bright and warm
    standardYellowDim: new Float32Array([0.78, 0.72, 0.55]),        // Moderately dimmed yellowish tint
    standardYellowSoft: new Float32Array([0.68, 0.62, 0.47]),       // Gentle soft yellow glow
    standardYellowFaint: new Float32Array([0.58, 0.53, 0.40]),      // Subtle, faint yellowish ambiance
    standardYellowVeryFaint: new Float32Array([0.40, 0.37, 0.20]),  // Subtle, veryfaint yellowish ambiance
    standardYellowTouch: new Float32Array([0.20, 0.17, 0.10]),      // Subtle, extremelly faint yellowish ambiance
    dim: new Float32Array([0.45, 0.45, 0.40]),
    dimRed: new Float32Array([0.50, 0.225, 0.035]),
    fire: new Float32Array([0.94, 0.50, 0.07]),
    fireNew: new Float32Array([0.90, 0.45, 0.10]),
    fireSoft: new Float32Array([0.80, 0.40, 0.12]),                 // gentler flame, suitable for candles or torches
    fireDim: new Float32Array([0.68, 0.34, 0.10]),                  // muted, dim flame for subtle ambiance
    fireplace: new Float32Array([0.80, 0.40, 0.12]),
    fireplaceDim: new Float32Array([0.68, 0.34, 0.10]),
    fireSubtle: new Float32Array([0.235, 0.125, 0.018]),
    fireSubtleRed: new Float32Array([0.275, 0.120, 0.015]),
    fireNewSubtle: new Float32Array([0.225, 0.113, 0.025]),
    fireSoftSubtle: new Float32Array([0.200, 0.100, 0.030]),
    fireDimSubtle: new Float32Array([0.170, 0.085, 0.025]),
    fireSoftGreen: new Float32Array([0.02, 0.200, 0.02]),
    fireSoftBlue: new Float32Array([0.02, 0.02, 0.20]),
    red: new Float32Array([0.95, 0.70, 0.70]),
    lightRed: new Float32Array([0.5, 0.1, 0.1]),
    yellowgreen: new Float32Array([0.90, 0.90, 0.50]),
    darkYellow: new Float32Array([0.80, 0.80, 0.0]),
    veryDarkYellow: new Float32Array([0.50, 0.50, 0.0]),
    white: new Float32Array([1.0, 1.0, 1.0]),
    blue: new Float32Array([0.0, 0.0, 1.0]),
    lightBlue: new Float32Array([0.0, 0.0, 0.5]),
    fullRed: new Float32Array([1.0, 0.0, 0.0]),
    gold: new Float32Array([0.831372, 0.686274, 0.21568627]),
    silver: new Float32Array([0.752941176, 0.752941176, 0.752941176]),
    copper: new Float32Array([0.776470588, 0.513725490, 0.274509804]),
    green: new Float32Array([0.0, 1.0, 0.0]),
    lightGreen: new Float32Array([0.0, 0.5, 0.0]),
    gray: new Float32Array([0.5, 0.5, 0.5]),
    darkgray: new Float32Array([0.25, 0.25, 0.25]),
    lightgray: new Float32Array([0.75, 0.75, 0.75]),
    emerald: new Float32Array([0.3137, 0.7843, 0.470588]),
    white: new Float32Array([1.0, 1.0, 1.0]),
    candle: new Float32Array([1.0, 0.823529, 0.1098]),
    dimCandle: new Float32Array([0.8, 0.7, 0.10]),
    weakCandle: new Float32Array([0.5, 0.41, 0.05]),
    softCandle: new Float32Array([0.85, 0.75, 0.25]),               // Gentle candle glow, soft yellow
    warmCandle: new Float32Array([0.70, 0.60, 0.15]),               // Warmer, slightly dimmer candlelight
    faintCandle: new Float32Array([0.55, 0.48, 0.10]),              // Very subdued, faint candle effect
    harshSun: new Float32Array([1.0, 1.0, 1.0]),
    normalSun: new Float32Array([0.9, 0.85, 0.8]),
    cyan: new Float32Array([0.0, 1.0, 1.0]),
    orange: new Float32Array([1.0, 0.65, 0.0]),
    pink: new Float32Array([1.0, 0.0, 0.5]),
    orangeDimmed: new Float32Array([0.8, 0.52, 0.0]),               // Slightly softer and warmer
    softOrange: new Float32Array([0.7, 0.45, 0.05]),                // Even more gentle, muted orange
    mutedOrange: new Float32Array([0.6, 0.4, 0.1]),                 // Most subdued, earthy orange
    steelAmbient: new Float32Array([0.30, 0.32, 0.34]),             // Soft, cool dark-gray base tone
    steelDiffuse: new Float32Array([0.55, 0.57, 0.59]),             // Brighter, reflective gray tone
    steelSpecular: new Float32Array([0.85, 0.87, 0.89]),            // Bright specular highlights with bluish tint
    moonlightBright: new Float32Array([0.60, 0.65, 0.75]),          // Bright, cool moonlight, silvery-blue tint
    moonlightSoft: new Float32Array([0.45, 0.50, 0.60]),            // Gentle, softer moon glow
    moonlightFaint: new Float32Array([0.30, 0.35, 0.45]),           // Very subtle, dim moonlight for minimal illumination
    sunlightBright: new Float32Array([0.95, 0.92, 0.85]),           // Bright, clear daytime sunlight
    sunlightWarm: new Float32Array([0.85, 0.78, 0.65]),             // Softer, warmer afternoon sunlight
    sunlightDusk: new Float32Array([0.70, 0.60, 0.50]),             // Subtle, warm dusk-like sunlight
    sunlightGoldenHour: new Float32Array([0.90, 0.68, 0.45]),       // Warm, glowing, rich sunset illumination
    sunlightGoldenHourSoft: new Float32Array([0.78, 0.56, 0.38]),   // Gentle, softer golden-orange, subtle late sunset ambiance

    //strong remote sources
    sun: new Float32Array([80 * 0.85, 80 * 0.78, 80 * 0.65]),
    mediumSun: new Float32Array([40 * 0.85, 40 * 0.78, 40 * 0.65]),
    weakSun: new Float32Array([22 * 0.85, 22 * 0.78, 21 * 0.65]),

    //spec colors
    weakNeutral: new Float32Array([0.10, 0.10, 0.10]),
    mediumNeutral: new Float32Array([0.55, 0.55, 0.55]),
    strongNeutral: new Float32Array([0.90, 0.90, 0.90]),

    //
    none: new Float32Array([0.0, 0.0, 0.0]),
};

/** Materials */

const MATERIAL = {
    VERSION: "1.08",
    wall: new Material(LIGHT_COLORS.gray, LIGHT_COLORS.lightgray, LIGHT_COLORS.darkgray, 0.8),
    marble: new Material(LIGHT_COLORS.gray, LIGHT_COLORS.lightgray, LIGHT_COLORS.darkgray, 0.85, 0.05, 0.0, 0.25),
    standard: new Material(LIGHT_COLORS.standard, LIGHT_COLORS.standard, LIGHT_COLORS.standard, 0.125),
    standardShine: new Material(LIGHT_COLORS.standard, LIGHT_COLORS.standard, LIGHT_COLORS.standard, 0.8),
    paper: new Material(LIGHT_COLORS.standard, LIGHT_COLORS.white, LIGHT_COLORS.white, 0.8),
    gold: new Material(LIGHT_COLORS.gold, LIGHT_COLORS.mediumNeutral, LIGHT_COLORS.strongNeutral, 0.90, 0.10, 0.99, 0.5),
    silver: new Material(LIGHT_COLORS.silver, LIGHT_COLORS.mediumNeutral, LIGHT_COLORS.strongNeutral, 0.90, 0.10, 0.99, 0.5),
    copper: new Material(LIGHT_COLORS.copper, LIGHT_COLORS.mediumNeutral, LIGHT_COLORS.strongNeutral, 0.90, 0.10, 0.99, 0.5),
    redShine: new Material(LIGHT_COLORS.fullRed, LIGHT_COLORS.fullRed, LIGHT_COLORS.fullRed, 0.5, 0.10, 0.99, 0.5),
    blueShine: new Material(LIGHT_COLORS.blue, LIGHT_COLORS.blue, LIGHT_COLORS.blue, 0.5, 0.10, 0.99, 0.5),
    fire: new Material(LIGHT_COLORS.fire, LIGHT_COLORS.fire, LIGHT_COLORS.fire, 0.5),
    greenShine: new Material(LIGHT_COLORS.green, LIGHT_COLORS.green, LIGHT_COLORS.green, 0.90, 0.10, 0.99, 0.5),
    greenFluence: new Material(LIGHT_COLORS.green, LIGHT_COLORS.lightGreen, LIGHT_COLORS.green, 0.05),
    blueFluence: new Material(LIGHT_COLORS.lightBlue, LIGHT_COLORS.lightBlue, LIGHT_COLORS.lightBlue, 0.05),
    blueShine: new Material(LIGHT_COLORS.lightBlue, LIGHT_COLORS.lightBlue, LIGHT_COLORS.lightBlue, 0.90, 0.10, 0.99, 0.5),
    redFluence: new Material(LIGHT_COLORS.fullRed, LIGHT_COLORS.lightRed, LIGHT_COLORS.fullRed, 0.05),
    emeraldShine: new Material(LIGHT_COLORS.emerald, LIGHT_COLORS.emerald, LIGHT_COLORS.emerald, 0.5, 0.10, 0.99, 0.5),
    whiteShine: new Material(LIGHT_COLORS.white, LIGHT_COLORS.white, LIGHT_COLORS.white, 0.99, 0.10, 0.99, 0.5),
    cyanShine: new Material(LIGHT_COLORS.cyan, LIGHT_COLORS.cyan, LIGHT_COLORS.cyan, 0.99, 0.10, 0.99, 0.5),
    orangeShine: new Material(LIGHT_COLORS.orange, LIGHT_COLORS.orange, LIGHT_COLORS.orange, 0.99, 0.10, 0.99, 0.5),
    pinkShine: new Material(LIGHT_COLORS.pink, LIGHT_COLORS.pink, LIGHT_COLORS.pink, 0.99, 0.10, 0.99, 0.5),
    steel: new Material(LIGHT_COLORS.steelAmbient, LIGHT_COLORS.steelDiffuse, LIGHT_COLORS.steelSpecular, 0.85, 0.10, 0.99, 0.5),

    princess: new Material(
        LIGHT_COLORS.standard,  // ambientColor
        LIGHT_COLORS.standard,  // diffuseColor
        LIGHT_COLORS.standard,  // specularColor
        0.45,                   // shininess, 0.375
        0.001,                   // roughness      
        0.001,                      // metallic       
        0.35                     // fresnelStrength
    ),

    // other
    wood: new Material(
        [0.20, 0.12, 0.06], // ambientColor
        [0.45, 0.35, 0.18], // diffuseColor
        LIGHT_COLORS.weakNeutral,
        0.10,               // shininess: becomes 12.8
        0.85,               // roughness
        0.0,                // metallic
        0.03                // fresnelStrength
    ),
    polishedWood: new Material(
        [0.20, 0.12, 0.06], // ambientColor
        [0.45, 0.35, 0.18], // diffuseColor
        LIGHT_COLORS.weakNeutral,
        0.10,               // shininess: becomes 12.8
        0.15,               // roughness
        0.0,                // metallic
        0.33                // fresnelStrength
    ),
    metal: new Material(
        [0.20, 0.20, 0.20], // ambientColor
        LIGHT_COLORS.mediumNeutral,
        LIGHT_COLORS.strongNeutral,
        0.60,               // shininess: becomes 76.8
        0.30,               // roughness
        1.0,                // metallic
        0.50                // fresnelStrength
    ),
    leather: new Material(
        [0.3, 0.3, 0.3],    // ambientColor
        [0.15, 0.15, 0.15], // diffuseColor: near black
        LIGHT_COLORS.mediumNeutral,
        0.90,               // shininess: becomes 76.8
        0.20,               // roughness
        0.5,                // metallic
        0.12                // fresnelStrength
    ),
    redLeather: new Material(
        [0.35, 0.35, 0.35], // ambientColor
        [0.35, 0.05, 0.05], // diffuseColor:
        LIGHT_COLORS.mediumNeutral,
        0.90,               // shininess: becomes 76.8
        0.20,               // roughness
        0.5,                // metallic
        0.2                // fresnelStrength
    ),
    rock: new Material(
        LIGHT_COLORS.standard, // ambientColor
        LIGHT_COLORS.standard, // diffuseColor:
        LIGHT_COLORS.mediumNeutral,
        0.20,               // shininess: becomes 76.8
        0.60,               // roughness
        0.01,                // metallic
        0.05                // fresnelStrength
    ),
};

console.log(`%cMATERIAL v${MATERIAL.VERSION} loaded.`, "color: #888");
if (ENGINE.verbose) console.table(MATERIAL);