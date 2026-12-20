/**
 * ============================================================================
 * STRENGTH TRACKER — CATÁLOGO DE EJERCICIOS
 * [SEC-XX] Catálogo canónico, máquinas y tabla de equivalencias
 * ============================================================================
 *
 * Fuente de verdad para normalización de ejercicios.
 * Extraído del análisis de 34 semanas de datos (738 ejercicios, 675 combinaciones únicas).
 *
 * REGLAS:
 * 1. Un ejercicio canónico + una máquina/implemento = un único exercise_id estable.
 * 2. exercise_id SIEMPRE = <exercise_id_canónico>-<machine_id>
 * 3. name SIEMPRE = nombre canónico sin calificadores
 * 4. equipment_csv_name = copia exacta del catálogo de máquinas
 * 5. Objeto/volumen/descarga → en recommendations, NUNCA en nombre
 */

// ============================================================================
// CATÁLOGO DE EJERCICIOS CANÓNICOS
// ============================================================================
export const EXERCISE_CATALOG = {
  // --- Pecho ---
  press_pecho: { name: "Press de pecho", group: "pecho", pattern: "empuje_horizontal" },
  press_inclinado: { name: "Press inclinado", group: "pecho", pattern: "empuje_horizontal" },
  aperturas: { name: "Aperturas", group: "pecho", pattern: "apertura" },

  // --- Espalda ---
  jalon_pecho: { name: "Jalón al pecho", group: "espalda", pattern: "traccion_vertical" },
  remo: { name: "Remo", group: "espalda", pattern: "traccion_horizontal" },
  remo_bajo: { name: "Remo bajo", group: "espalda", pattern: "traccion_horizontal" },
  upper_back: { name: "Upper back", group: "espalda", pattern: "traccion_vertical" },
  pull_over: { name: "Pull-over", group: "espalda", pattern: "traccion_vertical" },
  face_pull: { name: "Face-pull", group: "espalda", pattern: "traccion_horizontal" },
  dominadas: { name: "Dominadas", group: "espalda", pattern: "traccion_vertical" },

  // --- Bíceps ---
  curl_biceps: { name: "Curl de bíceps", group: "bíceps", pattern: "flexion_codo" },
  curl_martillo: { name: "Curl martillo", group: "bíceps", pattern: "flexion_codo" },
  curl_invertido: { name: "Curl invertido", group: "antebrazo", pattern: "flexion_codo" },
  curl_concentrado: { name: "Curl concentrado", group: "bíceps", pattern: "flexion_codo" },
  curl_muneca: { name: "Curl de muñeca", group: "antebrazo", pattern: "flexion_codo" },
  enrollamiento_muneca: { name: "Enrollamiento de muñeca", group: "antebrazo", pattern: "flexion_codo" },

  // --- Tríceps ---
  extension_triceps: { name: "Extensión de tríceps", group: "tríceps", pattern: "extension_codo" },
  triceps_cuerda: { name: "Extensión de tríceps cuerda", group: "tríceps", pattern: "extension_codo" },
  triceps_barra: { name: "Extensión de tríceps barra", group: "tríceps", pattern: "extension_codo" },
  triceps_copa: { name: "Tríceps copa tras nuca", group: "tríceps", pattern: "extension_codo" },
  extension_supina: { name: "Extensión supina unilateral", group: "tríceps", pattern: "extension_codo" },

  // --- Hombros ---
  press_hombro: { name: "Press de hombro", group: "hombros", pattern: "empuje_vertical" },
  elevacion_lateral: { name: "Elevación lateral", group: "hombros", pattern: "abduccion_hombro" },
  deltoides_posterior: { name: "Deltoides posterior", group: "hombros", pattern: "extension_hombro" },
  rotaciones_externas: { name: "Rotaciones externas", group: "hombros", pattern: "rotacion_externa" },

  // --- Pierna ---
  sentadilla: { name: "Sentadilla", group: "pierna", pattern: "dominante_rodilla" },
  prensa_piernas: { name: "Prensa de piernas", group: "pierna", pattern: "dominante_rodilla" },
  peso_muerto_rumano: { name: "Peso muerto rumano", group: "pierna", pattern: "bisagra_cadera" },
  peso_muerto_convencional: { name: "Peso muerto convencional", group: "pierna", pattern: "bisagra_cadera" },
  extension_piernas: { name: "Extensión de piernas", group: "cuádriceps", pattern: "extension_rodilla" },
  curl_femoral_sentado: { name: "Curl femoral sentado", group: "isquiotibiales", pattern: "flexion_rodilla" },
  curl_femoral_tumbado: { name: "Curl femoral tumbado", group: "isquiotibiales", pattern: "flexion_rodilla" },
  elevacion_talones: { name: "Elevación de talones", group: "pantorrilla", pattern: "extension_tobillo" },

  // --- Cadera ---
  abduccion_cadera: { name: "Abducción de cadera", group: "cadera", pattern: "abduccion_cadera" },
  aduccion_cadera: { name: "Aducción de cadera", group: "cadera", pattern: "aduccion_cadera" },
  puente_gluteo: { name: "Puente de glúteo", group: "glúteos", pattern: "extension_cadera" },

  // --- Core ---
  plancha: { name: "Plancha", group: "core", pattern: "core" },
  plancha_rkc: { name: "Plancha RKC de alta tensión", group: "core", pattern: "core" },
  abdominal_machine: { name: "Máquina de abdominales", group: "core", pattern: "core" },
  abdominal_bench: { name: "Abdominal bench", group: "core", pattern: "core" },
  ab_crunch: { name: "Banco de abdominales", group: "core", pattern: "core" },
  dead_bug: { name: "Dead bug", group: "core", pattern: "core" },
  ghd: { name: "Banco GHD", group: "core_posterior", pattern: "extension_cadera" },
  giros_rusos: { name: "Giros rusos en polea", group: "core", pattern: "rotacion_tronco" },
  pallof_press: { name: "Press Pallof en polea", group: "core", pattern: "antirotacion" },
  elevacion_rodillas: { name: "Elevación de rodillas en jaula", group: "core", pattern: "flexion_cadera" },

  // --- Pliometría ---
  cajon_pliometrico: { name: "Cajón pliométrico", group: "pliometría", pattern: "pliometria" },

  // --- Cardio ---
  tecnica_carreta: { name: "Técnica carreta", group: "cardio", pattern: "cardio" },
  flexiones: { name: "Flexiones", group: "pecho", pattern: "empuje_horizontal" },
  cruce_poleas: { name: "Cruce de poleas", group: "pecho", pattern: "apertura" },
};

// ============================================================================
// CATÁLOGO DE MÁQUINAS / IMPLEMENTOS
// ============================================================================
export const MACHINE_CATALOG = {
  selector: { name: "Selector", equipment_csv: "Selector" },
  polea: { name: "Polea", equipment_csv: "Polea" },
  hammer_strength: { name: "Hammer Strength", equipment_csv: "Hammer Strength" },
  pure_strength: { name: "Pure Strength", equipment_csv: "Pure Strength" },
  barra_ondulada: { name: "Barra ondulada", equipment_csv: "Barra ondulada" },
  barra_recta: { name: "Barra recta", equipment_csv: "Barra recta" },
  mancuernas: { name: "Mancuernas", equipment_csv: "Mancuernas" },
  peso_corporal: { name: "Peso corporal", equipment_csv: "Peso corporal" },
  cable_tower: { name: "Cable tower", equipment_csv: "Cable Tower" },
  smith_machine: { name: "Smith machine", equipment_csv: "Smith Machine" },
  ghd_bench: { name: "Banco GHD", equipment_csv: "GHD Bench" },
  plyo_box: { name: "Cajón pliométrico", equipment_csv: "Plyo Box" },
  bodyweight: { name: "Peso corporal", equipment_csv: "Bodyweight" },
  machine: { name: "Máquina", equipment_csv: "Machine" },
  ab_bench: { name: "Banco abdominal", equipment_csv: "Abdominal Bench" },
  ab_crunch_machine: { name: "Banco crunch", equipment_csv: "Banco Crunch" },
  hip_thrust_machine: { name: "Máquina hip thrust", equipment_csv: "Hip Thrust Machine" },
  row_machine: { name: "Máquina de remo", equipment_csv: "Row Machine" },
  shoulder_press_machine: { name: "Máquina de press de hombro", equipment_csv: "Shoulder Press Machine" },
  seated_row_machine: { name: "Máquina de remo sentado", equipment_csv: "Seated Row Machine" },
  lat_pulldown_station: { name: "Estación de jalón al pecho", equipment_csv: "Lat Pulldown Station" },
  prone_leg_curl_machine: { name: "Máquina de curl femoral tumbado", equipment_csv: "Lying Leg Curl Machine" },
  seated_leg_curl_machine: { name: "Máquina de curl femoral sentado", equipment_csv: "Seated Leg Curl Station" },
  leg_extension_machine: { name: "Máquina de extensión de piernas", equipment_csv: "Leg Extension Machine" },
  leg_press_machine: { name: "Máquina de prensa", equipment_csv: "Leg Press Machine" },
  delt_machine: { name: "Máquina de deltoides", equipment_csv: "Delts Machine" },
  rear_delt_machine: { name: "Máquina de deltoides posterior", equipment_csv: "Delts Machine (Rear Delt)" },
  arm_curl_machine: { name: "Máquina de bíceps", equipment_csv: "ARM CURL" },
  arm_extension_machine: { name: "Máquina de tríceps", equipment_csv: "ARM EXTENSION" },
  upper_back_machine: { name: "Máquina de upper back", equipment_csv: "UPPER BACK" },
  total_abdominal_machine: { name: "Máquina abdominal total", equipment_csv: "TOTAL ABDOMINAL" },
  leg_curl_machine: { name: "Máquina de curl femoral", equipment_csv: "LEG CURL" },
  leg_extension_machine_2: { name: "Máquina de extensión de piernas", equipment_csv: "LEG EXTENSION" },
  leg_press_machine_2: { name: "Máquina de prensa", equipment_csv: "LEG PRESS" },
  low_row_machine: { name: "Máquina de remo bajo", equipment_csv: "LOW ROW" },
  upper_back_machine_2: { name: "Máquina de upper back", equipment_csv: "UPPER BACK" },
  cable_tower_machine: { name: "Torre de cable", equipment_csv: "CABLE TOWER" },
  hip_thrust_pure: { name: "Máquina hip thrust pure", equipment_csv: "HIP THRUST PURE" },
  pure_biceps_curl: { name: "Curl bíceps pure strength", equipment_csv: "PURE BICEPS CURL" },
  pure_low_row: { name: "Remo bajo pure strength", equipment_csv: "PURE LOW ROW" },
  reverse_fly_machine: { name: "Máquina de vuelos posteriores", equipment_csv: "REVERSE FLY" },
  prone_leg_curl: { name: "Curl femoral tumbado", equipment_csv: "PRONE LEG CURL" },
  functional_rack: { name: "Jaula funcional", equipment_csv: "FUNCTIONAL RACK" },
  chest_press_machine: { name: "Máquina de press de pecho", equipment_csv: "CHEST PRESS" },
  pulley_station: { name: "Estación de polea", equipment_csv: "Low Pulley Station" },
  abductor_machine: { name: "Máquina de abducción", equipment_csv: "Abductor Machine" },
  adductor_machine: { name: "Máquina de aducción", equipment_csv: "Adductor Machine" },
};

// ============================================================================
// TABLA DE EQUIVALENCIAS: LEGACY → CANÓNICO
// ============================================================================
// Cada entrada mapea un exercise_id legacy a su exercise_id canónico.
// Extraído del análisis de 675 combinaciones únicas en el backup.
export const EXERCISE_ALIASES = {
  // === PRESS DE PECHO ===
  bench_press: "press_pecho",
  bench_press_S20: "press_pecho",
  bench_press_S21: "press_pecho",
  bench_press_S22: "press_pecho",
  bench_press_S23: "press_pecho",
  bench_press_S24: "press_pecho",
  bench_press_S25: "press_pecho",
  bench_press_S26: "press_pecho",
  bench_press_S27: "press_pecho",
  bench_press_S28: "press_pecho",
  bench_press_S29: "press_pecho",
  bench_press_S31: "press_pecho",
  bench_press_S32: "press_pecho",
  bench_press_S33: "press_pecho",
  bench_press_S34: "press_pecho",
  bench_press_S35: "press_pecho",
  bench_press_S36: "press_pecho",
  bench_press_S37: "press_pecho",
  bench_press_S6_V4: "press_pecho",
  bench_press_S7: "press_pecho",
  bench_press_S8: "press_pecho",
  bench_press_S9: "press_pecho",
  bench_press_s10: "press_pecho",
  bench_press_s11: "press_pecho",
  bench_press_s12: "press_pecho",
  bench_press_s13: "press_pecho",
  bench_press_s14: "press_pecho",
  bench_press_s15: "press_pecho",
  bench_press_s16: "press_pecho",
  bench_press_s13_merged: "press_pecho",
  press_inclinado_S24: "press_inclinado",
  press_inclinado_S25: "press_inclinado",
  press_inclinado_S26: "press_inclinado",
  press_inclinado_S27: "press_inclinado",
  incline_press_S8: "press_inclinado",
  incline_press_S9: "press_inclinado",

  // === JALÓN AL PECHO ===
  jalon_pecho_cable_machine: "jalon_pecho",
  cable_lat_pulldown: "jalon_pecho",
  cable_lat_pulldown_C: "jalon_pecho",
  cable_lat_pulldown_S5: "jalon_pecho",
  cable_lat_pulldown_volume: "jalon_pecho",
  lat_pull_S6_V4: "jalon_pecho",
  lat_pull_S7: "jalon_pecho",
  lat_pulldown_S8: "jalon_pecho",
  lat_pulldown_S9: "jalon_pecho",
  lat_pull_s10: "jalon_pecho",
  lat_pull_s11: "jalon_pecho",
  lat_pull_s12: "jalon_pecho",
  lat_pull_s13: "jalon_pecho",
  lat_pull_s14: "jalon_pecho",
  lat_pull_s15: "jalon_pecho",
  lat_pull_s16: "jalon_pecho",
  lat_pull_S21: "jalon_pecho",
  lat_pull_S22: "jalon_pecho",
  lat_pull_S23: "jalon_pecho",
  lat_pull_S24: "jalon_pecho",
  lat_pull_S25: "jalon_pecho",
  lat_pull_S26: "jalon_pecho",
  lat_pull_S27: "jalon_pecho",
  lat_pull_S28: "jalon_pecho",
  lat_pull_S29_intensificacion: "jalon_pecho",
  lat_pull_S31_intensificacion: "jalon_pecho",
  lat_pull_S32_intensificacion: "jalon_pecho",
  lat_pull_S33: "jalon_pecho",
  lat_pull_S33_intensificacion: "jalon_pecho",
  lat_pull_S34: "jalon_pecho",
  lat_pull_S35: "jalon_pecho",
  lat_pull_S36: "jalon_pecho",
  lat_pull_S37: "jalon_pecho",

  // === REMO BAJO ===
  remo_bajo_row_machine: "remo_bajo",
  remo_bajo_cable_machine: "remo_bajo",
  low_row: "remo_bajo",
  low_row_A_S5: "remo_bajo",
  low_row_C: "remo_bajo",
  low_row_C_S5: "remo_bajo",
  low_row_volume: "remo_bajo",
  low_row_S6_V4: "remo_bajo",
  low_row_S7: "remo_bajo",
  low_row_S8: "remo_bajo",
  low_row_S9: "remo_bajo",
  low_row_s10: "remo_bajo",
  low_row_s11: "remo_bajo",
  low_row_s12: "remo_bajo",
  low_row_s13: "remo_bajo",
  low_row_s13_merged: "remo_bajo",
  low_row_s14: "remo_bajo",
  low_row_s15: "remo_bajo",
  low_row_s16: "remo_bajo",
  low_row_S21: "remo_bajo",
  low_row_S22: "remo_bajo",
  low_row_S23: "remo_bajo",
  low_row_S24: "remo_bajo",
  low_row_S25: "remo_bajo",
  low_row_S26: "remo_bajo",
  low_row_S27: "remo_bajo",
  low_row_S28: "remo_bajo",
  low_row_S29: "remo_bajo",
  low_row_S31: "remo_bajo",
  low_row_S32: "remo_bajo",
  low_row_S33: "remo_bajo",
  low_row_S34: "remo_bajo",
  low_row_S35: "remo_bajo",
  low_row_S36: "remo_bajo",
  low_row_S37: "remo_bajo",

  // === UPPER BACK ===
  upper_back_machine: "upper_back",
  upper_back: "upper_back",
  upper_back_volume: "upper_back",
  upper_back_recovery: "upper_back",
  upper_back_rec_S5: "upper_back",
  upper_back_light_s14: "upper_back",
  upper_back_S7: "upper_back",
  upper_back_S8: "upper_back",
  upper_back_S9: "upper_back",
  upper_back_s10: "upper_back",
  upper_back_s11: "upper_back",
  upper_back_s12: "upper_back",
  upper_back_s13: "upper_back",
  upper_back_s14: "upper_back",
  upper_back_s15: "upper_back",
  upper_back_s16: "upper_back",
  opt_upper_back_S21: "upper_back",
  opt_upper_back_S22: "upper_back",
  opt_upper_back_S23: "upper_back",
  opt_upper_back_S24: "upper_back",
  opt_upper_back_S25: "upper_back",
  opt_upper_back_S26: "upper_back",

  // === CURL DE BÍCEPS ===
  curl_biceps_machine: "curl_biceps",
  curl_biceps_cable_machine: "curl_biceps",
  arm_curl: "curl_biceps",
  arm_curl_A_fixed: "curl_biceps",
  arm_curl_S6_V4: "curl_biceps",
  arm_curl_S33: "curl_biceps",
  arm_curl_s10: "curl_biceps",
  arm_curl_s11: "curl_biceps",
  arm_curl_s12: "curl_biceps",
  arm_curl_S21: "curl_biceps",
  arm_curl_S22: "curl_biceps",
  arm_curl_S23: "curl_biceps",
  arm_curl_S24: "curl_biceps",
  arm_curl_S25: "curl_biceps",
  arm_curl_S26: "curl_biceps",
  arm_curl_S27: "curl_biceps",
  arm_curl_S28: "curl_biceps",
  arm_curl_S29: "curl_biceps",
  arm_curl_S31: "curl_biceps",
  arm_curl_S32: "curl_biceps",
  arm_curl_S34: "curl_biceps",
  arm_curl_S35: "curl_biceps",
  arm_curl_S36: "curl_biceps",
  arm_curl_S37: "curl_biceps",
  arm_curl_mach_s15: "curl_biceps",
  arm_curl_mach_s16: "curl_biceps",
  opt_curl_S7: "curl_biceps",
  opt_curl_v2_S7: "curl_biceps",
  opt_curl_S8: "curl_biceps",
  opt_armcurl_mach_s13: "curl_biceps",
  opt_armcurl_mach_s15: "curl_biceps",
  opt_armcurl_cable_s11: "curl_biceps",
  opt_armcurl_cable_s12: "curl_biceps",
  opt_armcurl_cable_s14: "curl_biceps",
  arm_curl_cable_S9: "curl_biceps",
  arm_curl_cable_s13: "curl_biceps",
  arm_curl_cable_s14: "curl_biceps",
  cable_curl_S20: "curl_biceps",
  pure_biceps_S20: "curl_biceps",

  // === CURL MARTILLO ===
  opt_hammer_S21: "curl_martillo",
  opt_hammer_S22: "curl_martillo",
  opt_hammer_S23: "curl_martillo",
  opt_hammer_S24: "curl_martillo",
  opt_hammer_S25: "curl_martillo",
  hammer_curl_cable_D4: "curl_martillo",
  hammer_curl_cable_D4_S32: "curl_martillo",
  curl_biceps_cable_s13: "curl_biceps",

  // === CURL INVERTIDO ===
  opt_reverse_curl_S27: "curl_invertido",
  opt_reverse_curl_S29: "curl_invertido",
  opt_reverse_curl_S31: "curl_invertido",
  opt_reverse_curl_S32: "curl_invertido",
  opt_reverse_curl_S33: "curl_invertido",
  opt_reverse_curl_S34: "curl_invertido",
  opt_reverse_curl_S35: "curl_invertido",
  opt_reverse_curl_S36: "curl_invertido",
  opt_reverse_curl_S37: "curl_invertido",
  opt_curl_polea_S8: "curl_biceps",

  // === EXTENSIÓN DE TRÍCEPS ===
  extension_triceps_machine: "extension_triceps",
  extension_triceps_cable_machine: "extension_triceps",
  arm_ext_S33: "extension_triceps",
  arm_ext_S6_V4: "extension_triceps",
  arm_ext_S7: "extension_triceps",
  triceps_ext_S8: "extension_triceps",
  arm_ext_s10: "extension_triceps",
  arm_ext_s11: "extension_triceps",
  arm_ext_s12: "extension_triceps",
  arm_ext_mach_s15: "extension_triceps",
  arm_ext_s16: "extension_triceps",
  arm_ext_S20: "extension_triceps",
  arm_ext_S21: "extension_triceps",
  arm_ext_S22: "extension_triceps",
  arm_ext_S23: "extension_triceps",
  arm_ext_S24: "extension_triceps",
  arm_ext_S25: "extension_triceps",
  arm_ext_S26: "extension_triceps",
  arm_ext_S27: "extension_triceps",
  arm_ext_S28: "extension_triceps",
  arm_ext_S29: "extension_triceps",
  arm_ext_S31: "extension_triceps",
  arm_ext_S32: "extension_triceps",
  arm_ext_S34: "extension_triceps",
  arm_ext_S35: "extension_triceps",
  arm_ext_S36: "extension_triceps",
  arm_ext_S37: "extension_triceps",
  triceps_ext_cable_S9: "triceps_cuerda",
  triceps_cable_S21: "triceps_cuerda",
  triceps_cable_S22: "triceps_cuerda",
  triceps_cable_S23: "triceps_cuerda",
  cable_triceps_S20: "triceps_cuerda",
  triceps_bar_S24: "triceps_barra",
  triceps_inv_S25: "extension_triceps",
  triceps_copa_S26: "triceps_copa",
  triceps_supine_S27: "extension_supina",
  triceps_supine_unilateral_S28: "extension_supina",
  triceps_unilateral_supine_D4: "extension_supina",
  triceps_unilateral_supine_D4_S32: "extension_supina",
  triceps_overhead_rope_S29: "triceps_copa",
  triceps_overhead_rope_S31: "triceps_copa",
  triceps_overhead_rope_S32: "triceps_copa",
  triceps_overhead_rope_S33: "triceps_copa",
  triceps_overhead_rope_S34: "triceps_copa",
  triceps_ext_cable_s13: "triceps_cuerda",
  triceps_ext_cable_s13_merged: "triceps_cuerda",
  triceps_ext_cable_s14: "triceps_cuerda",

  // === PRESS DE HOMBRO ===
  press_hombros_shoulder_press_machine: "press_hombro",

  // === DELTOIDES POSTERIOR / REVERSE FLY ===
  rear_delts: "deltoides_posterior",
  rear_delts_S6_V4: "deltoides_posterior",
  reverse_fly_rear_delt_machine: "deltoides_posterior",
  delts_mach_s10: "deltoides_posterior",
  delts_mach_s11: "deltoides_posterior",
  delts_mach_s12: "deltoides_posterior",
  delts_mach_s13: "deltoides_posterior",
  delts_mach_s14: "deltoides_posterior",
  delts_mach_s15: "deltoides_posterior",
  delts_mach_s16: "deltoides_posterior",
  reverse_fly_S6_V4: "deltoides_posterior",
  reverse_fly_S7: "deltoides_posterior",
  rev_fly_S8: "deltoides_posterior",
  reverse_fly_S21: "deltoides_posterior",
  reverse_fly_S22: "deltoides_posterior",
  reverse_fly_S23: "deltoides_posterior",
  reverse_fly_S24: "deltoides_posterior",
  reverse_fly_S25: "deltoides_posterior",
  reverse_fly_S26: "deltoides_posterior",
  reverse_fly_S27: "deltoides_posterior",
  reverse_fly_S28: "deltoides_posterior",
  reverse_fly_S29: "deltoides_posterior",
  reverse_fly_S31: "deltoides_posterior",
  reverse_fly_S32: "deltoides_posterior",
  reverse_fly_S33: "deltoides_posterior",

  // === ELEVACIÓN LATERAL ===
  elevacion_lateral_machine: "elevacion_lateral",

  // === PULL-OVER ===
  pull_over_cable_machine: "pull_over",
  pullover_opt: "pull_over",
  pullover_recovery: "pull_over",
  pullover_S6_V4: "pull_over",
  pullover_C_opt: "pull_over",
  cable_pullover: "pull_over",
  opt_pullover_S7: "pull_over",
  opt_pullover_S8: "pull_over",
  opt_pullover_S9: "pull_over",
  opt_pullover_s11: "pull_over",
  opt_pullover_s12: "pull_over",
  opt_pullover_s13: "pull_over",
  opt_pullover_s14: "pull_over",
  opt_pullover_s15: "pull_over",
  opt_pullover_S21: "pull_over",
  opt_pullover_S22: "pull_over",
  opt_pullover_S23: "pull_over",
  opt_pullover_S24: "pull_over",
  opt_pullover_S25: "pull_over",
  opt_pullover_S26: "pull_over",
  opt_pullover_S27: "pull_over",
  opt_pullover_S28: "pull_over",
  opt_pullover_S29: "pull_over",
  opt_pullover_S31: "pull_over",
  opt_pullover_S32: "pull_over",
  opt_pullover_S33: "pull_over",
  opt_pullover_rec_s14: "pull_over",

  // === FACE-PULL ===
  face_pull_cable_machine: "face_pull",
  face_pull_S7: "face_pull",
  facepull_S8: "face_pull",
  facepull_S9: "face_pull",
  opt_facepull_s11: "face_pull",
  opt_facepull_s12: "face_pull",
  opt_facepull_s13: "face_pull",
  opt_facepull_s14: "face_pull",
  opt_facepull_s15: "face_pull",
  facepull_rec_s14: "face_pull",
  face_pull_S21: "face_pull",
  face_pull_S22: "face_pull",
  face_pull_S23: "face_pull",
  face_pull_S24: "face_pull",
  face_pull_S25: "face_pull",
  face_pull_S26: "face_pull",
  face_pull_S27: "face_pull",
  face_pull_S28: "face_pull",
  face_pull_S29: "face_pull",
  face_pull_S31: "face_pull",
  face_pull_S32: "face_pull",
  face_pull_S33: "face_pull",
  face_pull_S34: "face_pull",
  face_pull_S35: "face_pull",
  face_pull_S36: "face_pull",
  face_pull_S37: "face_pull",
  face_pull_light_D4: "face_pull",
  face_pull_light_D4_S32: "face_pull",
  opt_facepull_S20: "face_pull",

  // === SENTADILLA ===
  squat: "sentadilla",
  squat_S20: "sentadilla",
  sentadilla_S21: "sentadilla",
  sentadilla_S22: "sentadilla",
  sentadilla_S23: "sentadilla",
  sentadilla_S24: "sentadilla",
  sentadilla_S25: "sentadilla",
  sentadilla_S26: "sentadilla",
  sentadilla_S27: "sentadilla",
  sentadilla_S28: "sentadilla",
  hack_squat_machine: "sentadilla",

  // === PRENSA DE PIERNAS ===
  prensa_piernas_leg_press: "prensa_piernas",
  leg_press: "prensa_piernas",
  leg_press_light: "prensa_piernas",
  leg_press_B: "prensa_piernas",
  leg_press_C: "prensa_piernas",
  leg_press_B_S5: "prensa_piernas",
  leg_press_S6_V4: "prensa_piernas",
  leg_press_S7: "prensa_piernas",
  leg_press_S8: "prensa_piernas",
  leg_press_S9: "prensa_piernas",
  leg_press_s10: "prensa_piernas",
  leg_press_s11: "prensa_piernas",
  leg_press_s12: "prensa_piernas",
  leg_press_s13: "prensa_piernas",
  leg_press_s13_merged: "prensa_piernas",
  leg_press_s14: "prensa_piernas",
  leg_press_s15: "prensa_piernas",
  leg_press_s16: "prensa_piernas",
  leg_press_S21: "prensa_piernas",
  leg_press_S22: "prensa_piernas",
  leg_press_S23: "prensa_piernas",
  leg_press_S24: "prensa_piernas",
  leg_press_S25: "prensa_piernas",
  leg_press_S26: "prensa_piernas",
  leg_press_S27: "prensa_piernas",
  leg_press_S28: "prensa_piernas",
  leg_press_S29_descarga: "prensa_piernas",
  leg_press_S31_descarga: "prensa_piernas",
  leg_press_S32_descarga: "prensa_piernas",
  leg_press_S33_mantenimiento: "prensa_piernas",
  leg_press_S33_descarga: "prensa_piernas",
  leg_press_S34_descarga: "prensa_piernas",
  leg_press_S35_descarga: "prensa_piernas",
  leg_press_S36_descarga: "prensa_piernas",
  leg_press_S37_descarga: "prensa_piernas",

  // === EXTENSIÓN DE PIERNAS ===
  extension_piernas_leg_extension: "extension_piernas",
  leg_extension: "extension_piernas",
  leg_extension_opt: "extension_piernas",
  leg_extension_recovery: "extension_piernas",
  leg_ext_rec_S5: "extension_piernas",
  leg_ext_S6_V4: "extension_piernas",
  leg_ext_S7: "extension_piernas",
  leg_ext_S8: "extension_piernas",
  leg_ext_S9: "extension_piernas",
  leg_ext_s10: "extension_piernas",
  leg_ext_s11: "extension_piernas",
  leg_ext_s12: "extension_piernas",
  leg_ext_s13: "extension_piernas",
  leg_ext_s14: "extension_piernas",
  leg_ext_s15: "extension_piernas",
  leg_ext_s16: "extension_piernas",
  leg_ext_S21: "extension_piernas",
  leg_ext_S22: "extension_piernas",
  leg_ext_S23: "extension_piernas",
  leg_ext_S24: "extension_piernas",
  leg_ext_S25: "extension_piernas",
  leg_ext_S26: "extension_piernas",
  leg_ext_S27: "extension_piernas",
  leg_ext_S28: "extension_piernas",
  leg_ext_S29_descarga: "extension_piernas",
  leg_ext_S31_descarga: "extension_piernas",
  leg_ext_S34_descarga: "extension_piernas",
  opt_leg_ext_v2_S7: "extension_piernas",
  opt_leg_ext_S8_v2: "extension_piernas",
  opt_leg_ext_S9_v2: "extension_piernas",
  opt_leg_ext_s13_merged: "extension_piernas",
  opt_leg_ext_S21: "extension_piernas",
  opt_leg_ext_S22: "extension_piernas",
  opt_leg_ext_S23: "extension_piernas",

  // === CURL FEMORAL SENTADO ===
  curl_femoral_sentado_seated_leg_curl: "curl_femoral_sentado",
  leg_curl: "curl_femoral_sentado",
  leg_curl_B: "curl_femoral_sentado",
  leg_curl_B_S5: "curl_femoral_sentado",
  leg_curl_S6_D_V4: "curl_femoral_sentado",
  leg_curl_S7: "curl_femoral_sentado",
  leg_curl_S8: "curl_femoral_sentado",
  leg_curl_S9: "curl_femoral_sentado",
  leg_curl_s10: "curl_femoral_sentado",
  leg_curl_s11: "curl_femoral_sentado",
  leg_curl_s12: "curl_femoral_sentado",
  leg_curl_s13: "curl_femoral_sentado",
  leg_curl_s13_merged: "curl_femoral_sentado",
  leg_curl_s14: "curl_femoral_sentado",
  leg_curl_s15: "curl_femoral_sentado",
  leg_curl_s16: "curl_femoral_sentado",
  leg_curl_S21: "curl_femoral_sentado",
  leg_curl_S22: "curl_femoral_sentado",
  leg_curl_S23: "curl_femoral_sentado",
  leg_curl_S24: "curl_femoral_sentado",
  leg_curl_S25: "curl_femoral_sentado",
  leg_curl_S26: "curl_femoral_sentado",
  leg_curl_S27: "curl_femoral_sentado",
  leg_curl_S28: "curl_femoral_sentado",
  leg_curl_S29_mantenimiento: "curl_femoral_sentado",
  leg_curl_S31_mantenimiento: "curl_femoral_sentado",
  leg_curl_S32_mantenimiento: "curl_femoral_sentado",
  leg_curl_S33_mantenimiento: "curl_femoral_sentado",
  leg_curl_S34_mantenimiento: "curl_femoral_sentado",
  leg_curl_S35_mantenimiento: "curl_femoral_sentado",
  leg_curl_S36_mantenimiento: "curl_femoral_sentado",
  leg_curl_S37_mantenimiento: "curl_femoral_sentado",

  // === CURL FEMORAL TUMBADO ===
  curl_femoral_tumbado_lying_leg_curl: "curl_femoral_tumbado",
  prone_leg_curl_S7: "curl_femoral_tumbado",
  prone_leg_curl_S8: "curl_femoral_tumbado",
  prone_leg_curl_S9: "curl_femoral_tumbado",
  prone_leg_curl_s10: "curl_femoral_tumbado",
  prone_leg_curl_s11: "curl_femoral_tumbado",
  prone_leg_curl_s12: "curl_femoral_tumbado",
  prone_leg_curl_s13: "curl_femoral_tumbado",
  prone_leg_curl_s14: "curl_femoral_tumbado",
  prone_leg_curl_s15: "curl_femoral_tumbado",

  // === ELEVACIÓN DE TALONES ===
  calf_press_s11: "elevacion_talones",
  calf_press_s12: "elevacion_talones",
  calf_press_s13: "elevacion_talones",
  calf_press_s14: "elevacion_talones",
  calf_press_s15: "elevacion_talones",
  calf_press_s16: "elevacion_talones",
  opt_calf_press_s13_merged: "elevacion_talones",

  // === PESO MUERTO ===
  deadlift: "peso_muerto_convencional",
  peso_muerto_convencional_S21: "peso_muerto_convencional",
  peso_muerto_convencional_S22: "peso_muerto_convencional",
  peso_muerto_convencional_S23: "peso_muerto_convencional",
  peso_muerto_rumano_S24: "peso_muerto_rumano",
  peso_muerto_rumano_S25: "peso_muerto_rumano",
  peso_muerto_rumano_S26: "peso_muerto_rumano",
  peso_muerto_rumano_S27: "peso_muerto_rumano",
  peso_muerto_rumano_S28: "peso_muerto_rumano",
  dead_banco_S8: "peso_muerto_rumano",
  dead_banco_S9: "peso_muerto_rumano",
  dead_band_pull_S7: "peso_muerto_rumano",

  // === ABDUCCIÓN / ADUCCIÓN DE CADERA ===
  abduccion_cadera_abductor_machine: "abduccion_cadera",
  hip_abduction_B: "abduccion_cadera",
  hip_abduction_B_S5: "abduccion_cadera",
  hip_abd_S6_D_V4: "abduccion_cadera",
  hip_abd_S7: "abduccion_cadera",
  hip_abd_S8: "abduccion_cadera",
  hip_abd_S9: "abduccion_cadera",
  hip_abd_S21: "abduccion_cadera",
  hip_abd_S22: "abduccion_cadera",
  hip_abd_S23: "abduccion_cadera",
  hip_abd_S24: "abduccion_cadera",
  hip_abd_S25: "abduccion_cadera",
  hip_abd_S26: "abduccion_cadera",
  hip_abd_S27: "abduccion_cadera",
  hip_abd_S28: "abduccion_cadera",
  hip_abd_S29: "abduccion_cadera",
  hip_abd_S31: "abduccion_cadera",
  hip_abd_S32: "abduccion_cadera",
  hip_abd_S32_d2: "abduccion_cadera",
  hip_abd_S33: "abduccion_cadera",
  hip_abd_S33_d2: "abduccion_cadera",
  hip_abd_S34: "abduccion_cadera",
  hip_abd_S35: "abduccion_cadera",
  hip_abd_S36: "abduccion_cadera",
  hip_abd_S37: "abduccion_cadera",
  hip_abd_cable_s14_d4: "abduccion_cadera",
  cable_hip_abduction_open: "abduccion_cadera",

  aduccion_cadera_adductor_machine: "aduccion_cadera",
  hip_adduction_C: "aduccion_cadera",
  hip_adduction_C_S5: "aduccion_cadera",
  hip_add_S32: "aduccion_cadera",
  hip_add_S33: "aduccion_cadera",
  hip_add_S34: "aduccion_cadera",
  hip_add_S35: "aduccion_cadera",
  hip_add_S36: "aduccion_cadera",
  hip_add_S37: "aduccion_cadera",
  hip_add_cable_s14_d4: "aduccion_cadera",
  cable_hip_adduction_close: "aduccion_cadera",

  // === PUENTE DE GLÚTEO ===
  puente_gluteo_HIP_TRUST_PURE: "puente_gluteo",
  glute_bridge_smith_s11: "puente_gluteo",
  glute_bridge_smith_s12: "puente_gluteo",
  glute_bridge_smith_s13: "puente_gluteo",
  glute_bridge_smith_s13_merged: "puente_gluteo",
  glute_bridge_smith_s14: "puente_gluteo",
  glute_bridge_smith_s15: "puente_gluteo",
  glute_bridge_s16: "puente_gluteo",

  // === PLANCHA ===
  plancha_S21: "plancha",
  plancha_S22: "plancha",
  plancha_S23: "plancha",
  plancha_S24: "plancha",
  plancha_S25: "plancha",
  plancha_S26: "plancha",

  // === PLANCHA RKC ===
  rkc_plank_S29: "plancha_rkc",
  rkc_plank_S31: "plancha_rkc",
  rkc_plank_S32: "plancha_rkc",
  rkc_plank_S33: "plancha_rkc",

  // === MÁQUINA DE ABDOMINALES ===
  abdominales_abdominal_machine: "abdominal_machine",
  abdominales_abdominal_bench: "abdominal_bench",
  total_abdominal_A: "abdominal_machine",
  total_abdominal_B: "abdominal_machine",
  total_abdominal_C: "abdominal_machine",
  total_abdominal_recovery: "abdominal_machine",
  total_abdominal_A_S5: "abdominal_machine",
  abs_S6_V4: "abdominal_machine",
  abs_total_S7: "abdominal_machine",
  abs_total_v2_S7: "abdominal_machine",
  total_abs_S8: "abdominal_machine",
  total_abs_S9: "abdominal_machine",
  core_abs_s10: "abdominal_machine",
  core_abs_s11: "abdominal_machine",
  core_abs_s12: "abdominal_machine",
  core_abs_heavy_s12: "abdominal_machine",
  core_abs_s13: "abdominal_machine",
  core_abs_heavy_s13: "abdominal_machine",
  core_abs_s14: "abdominal_machine",
  core_abs_heavy_s14: "abdominal_machine",
  core_abs_light_s14: "abdominal_machine",
  core_abs_s15: "abdominal_machine",
  core_abs_heavy_s15: "abdominal_machine",
  core_abs_s16: "abdominal_machine",
  opt_core_mach_s11: "abdominal_machine",
  opt_core_mach_s12: "abdominal_machine",
  opt_core_mach_s13: "abdominal_machine",
  opt_core_mach_s14: "abdominal_machine",
  opt_core_mach_s15: "abdominal_machine",
  opt_abs_S20: "abdominal_machine",
  abs_total_S21: "abdominal_machine",
  abs_machine_S22: "abdominal_machine",
  abs_machine_S23: "abdominal_machine",
  abs_machine_S24: "abdominal_machine",
  abs_machine_S25: "abdominal_machine",
  abs_machine_S26: "abdominal_machine",
  abs_machine_S27: "abdominal_machine",
  abs_machine_S28: "abdominal_machine",
  abs_machine_S29: "abdominal_machine",
  abs_machine_S31: "abdominal_machine",
  abs_machine_S32: "abdominal_machine",
  abs_machine_S33: "abdominal_machine",
  abs_machine_S34: "abdominal_machine",
  abs_machine_S35: "abdominal_machine",
  abs_machine_S36: "abdominal_machine",
  abs_machine_S37: "abdominal_machine",

  // === ABDOMINAL BENCH ===
  abs_bench_S21: "abdominal_bench",
  abs_bench_S22: "abdominal_bench",
  abs_bench_S23: "abdominal_bench",
  abs_bench_S24: "abdominal_bench",
  abs_bench_S25: "abdominal_bench",
  abs_bench_S27: "abdominal_bench",
  abs_bench_S28: "abdominal_bench",
  abs_bench_S29: "abdominal_bench",
  abs_bench_S31: "abdominal_bench",
  abs_bench_S32: "abdominal_bench",
  abs_bench_S33: "abdominal_bench",
  abs_bench_S34: "abdominal_bench",
  abs_bench_S35: "abdominal_bench",
  abs_bench_S36: "abdominal_bench",
  abs_bench_S37: "abdominal_bench",
  core_abs_bench_D4: "abdominal_bench",
  core_abs_bench_D4_S32: "abdominal_bench",

  // === AB CRUNCH ===
  ab_crunch_S7: "ab_crunch",
  ab_crunch_S8: "ab_crunch",
  ab_crunch_S9: "ab_crunch",
  opt_abcrunch_s11: "ab_crunch",
  opt_abcrunch_s12: "ab_crunch",
  opt_abcrunch_s13: "ab_crunch",
  opt_abcrunch_s14: "ab_crunch",
  opt_abcrunch_s15: "ab_crunch",
  opt_abs_s16: "ab_crunch",

  // === GHD ===
  ghd_bench: "ghd",
  ghd_posterior_core: "ghd",
  ghd_bench_B: "ghd",
  ghd_isomeric_recovery: "ghd",
  ghd_bench_B_S5: "ghd",
  ghd_S6_D_V4: "ghd",
  ghd_bench_S7: "ghd",
  ghd_bench_S8: "ghd",
  ghd_bench_S9: "ghd",
  core_ghd_s10: "ghd",
  core_ghd_s11: "ghd",
  core_ghd_s12: "ghd",
  core_ghd_s13: "ghd",
  core_ghd_s14: "ghd",
  core_ghd_s15: "ghd",
  core_ghd_s16: "ghd",
  ghd_S21: "ghd",
  ghd_S22: "ghd",
  ghd_S23: "ghd",
  ghd_S24: "ghd",
  ghd_S25: "ghd",
  ghd_S26: "ghd",
  ghd_S27: "ghd",
  ghd_S28: "ghd",
  ghd_S29_mantenimiento: "ghd",
  ghd_S31_mantenimiento: "ghd",
  ghd_S32_mantenimiento: "ghd",
  ghd_S33_mantenimiento: "ghd",
  ghd_S34_mantenimiento: "ghd",
  ghd_S35_mantenimiento: "ghd",
  ghd_S36_mantenimiento: "ghd",
  ghd_S37_mantenimiento: "ghd",
  opt_ghd_iso_s14: "ghd",

  // === CAJÓN PLIOMÉTRICO ===
  cajon_pliometrico_plyo_box: "cajon_pliometrico",
  opt_plyo_S7: "cajon_pliometrico",
  opt_plyo_v2_S7: "cajon_pliometrico",
  opt_plyo_S8: "cajon_pliometrico",
  opt_plyo_S8_v2: "cajon_pliometrico",
  opt_plyo_S9: "cajon_pliometrico",
  opt_plyo_s10: "cajon_pliometrico",
  opt_plyo_s11: "cajon_pliometrico",
  opt_plyo_s12: "cajon_pliometrico",
  opt_plyo_s13: "cajon_pliometrico",
  opt_plyo_s14: "cajon_pliometrico",
  opt_plyo_s15: "cajon_pliometrico",
  opt_plyo_S22: "cajon_pliometrico",
  opt_plyo_S24: "cajon_pliometrico",
  opt_plyo_S25: "cajon_pliometrico",

  // === DEAD BUG ===
  core_dead_bug_S8: "dead_bug",
  core_dead_bug_S9: "dead_bug",
  opt_deadbug_s10: "dead_bug",
  core_deadbug_s11: "dead_bug",

  // === SUPER SERIES ===
  super_arms_S21: "curl_biceps",
  super_arms_S22: "curl_biceps",
  super_arms_S23: "curl_biceps",
  super_arms_S24: "curl_biceps",
  super_arms_S25: "curl_biceps",
  super_arms_S26: "curl_biceps",
  super_arms_S27: "curl_biceps",
  super_arms_S28: "curl_biceps",
  super_arms_S29: "curl_biceps",
  super_arms_S31: "curl_biceps",
  super_arms_S32: "curl_biceps",
  super_arms_S33: "curl_biceps",

  // === OTROS ===
  opt_forearm_S22: "curl_muneca",
  opt_forearm_S24: "curl_muneca",
  opt_forearm_S25: "curl_muneca",
  opt_forearm_S26: "curl_muneca",
  wrist_curl_cable_D4: "curl_muneca",
  wrist_curl_cable_D4_S32: "curl_muneca",
  opt_wrist_roller_S29: "enrollamiento_muneca",
  opt_wrist_roller_S31: "enrollamiento_muneca",
  opt_wrist_roller_S32: "enrollamiento_muneca",
  opt_wrist_roller_S33: "enrollamiento_muneca",
  opt_wrist_roller_S34: "enrollamiento_muneca",
  opt_wrist_roller_S35: "enrollamiento_muneca",
  opt_wrist_roller_S36: "enrollamiento_muneca",
  opt_wrist_roller_S37: "enrollamiento_muneca",
  opt_conc_biceps_S26: "curl_concentrado",
  pallof_press_S26: "pallof_press",
  seated_cable_twist_S28: "giros_rusos",
  hanging_knee_raise_S27: "elevacion_rodillas",
  push_test_cable_crossover_S35: "cruce_poleas",
  push_test_incline_S35: "flexiones",
  push_test_floor_S36: "flexiones",
  push_test_floor_S37: "flexiones",
  tecnica_carreta_Cinta: "tecnica_carreta",
  cinta_tecnica_carrera_D4_S32: "tecnica_carreta",
  chest_press_selector_S36: "press_pecho",
  chest_press_selector_S37: "press_pecho",

  // === AD-HOC (IDs genéricos → nombre identificado) ===
  mkkruvks70n6hfcygb2: "press_hombro",
  mkks1rebg1l03ytr78c: "extension_triceps",
  mkp1sz0l7h4l6s13gcv: "curl_biceps",
  mkqi9nmcuh23ogikvqd: "upper_back",
  mkthz6zakz57e1v4q6k: "abduccion_cadera",
  mler5x9bocm3hyxwlpn: "remo_bajo",
  mlor26b9n8wrw9yu87: "deltoides_posterior",
  mlui8pv3keh5i77ikh9: "deltoides_posterior",
  mluiligs5fnpzku025t: "curl_biceps",
  mlys7u6gte5g3uxrpd: "pull_over",
  mm4ierfejmdwwna475: "elevacion_talones",
  mm4ifv175tofbngrr9: "puente_gluteo",
  mna0ik6i53mioc0dyee: "elevacion_talones",
  moy20jgfz69z51cq08t: "elevacion_talones",
  moy2vkrni69gkxeo89k: "puente_gluteo",
  mov0e24lu6a6f2ypdf: "abdominal_machine",
  mov0h8yz5agf55esjw: "curl_femoral_tumbado",
  mov1cy0uva7l5fh3yms: "curl_biceps",
  mov1opgxh8u8nfhk2ra: "extension_triceps",
  mp0tu2spt2rv9oozeft: "extension_piernas",
  ms04xugf5d051upco7m: "tecnica_carreta",
};

// ============================================================================
// FUNCIONES DE NORMALIZACIÓN
// ============================================================================

/**
 * Normaliza un exercise_id legacy a su forma canónica.
 * @param {string} rawId - El exercise_id original
 * @returns {string} El exercise_id canónico normalizado
 */
export function normalizeExerciseId(rawId) {
  if (!rawId) return rawId;
  const cleaned = String(rawId).trim();
  return EXERCISE_ALIASES[cleaned] || cleaned;
}

/**
 * Normaliza una clave de catálogo de forma estable:
 * - minúsculas;
 * - sin diacríticos (Máquina → maquina);
 * - separadores no alfanuméricos → `_`;
 * - sin `_` sobrantes.
 * @param {*} value
 * @returns {string}
 */
export function normalizeCatalogKey(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const GENERAL_MACHINE_KEYS = new Set(['general', 'sin_maquina', 'sin_maquinas', 'sin_equipo']);
const UNASSIGNED_MACHINE_KEYS = new Set(['ad_hoc', 'adhoc', 'sin_asignar', 'sin_asignacion']);
const GENERIC_MACHINE_IDS = new Set(['machine', 'maquina']);

/**
 * Índice base de máquinas. Se construye una sola vez y nunca se muta.
 * Incluye id, nombre, equipment_csv y todos sus alias normalizados.
 */
let baseMachineLookup = null;

const addMachineEntry = (lookup, id, machine, custom) => {
  const entry = {
    id,
    key: id,
    name: String(machine.name || id),
    equipment_csv: String(machine.equipment_csv || machine.name || id),
    custom: Boolean(custom)
  };
  [id, entry.name, entry.equipment_csv].forEach((value) => {
    const key = normalizeCatalogKey(value);
    if (key && !lookup.has(key)) lookup.set(key, entry);
  });
};

const getBaseMachineLookup = () => {
  if (!baseMachineLookup) {
    baseMachineLookup = new Map();
    Object.entries(MACHINE_CATALOG).forEach(([id, machine]) => addMachineEntry(baseMachineLookup, id, machine, false));
  }
  return baseMachineLookup;
};

const machineIndexes = new WeakMap();
const getMachineLookup = (catalogs) => {
  const base = getBaseMachineLookup();
  if (!catalogs || !catalogs.machines || typeof catalogs.machines !== 'object' || Array.isArray(catalogs.machines)) {
    return base;
  }
  if (machineIndexes.has(catalogs.machines)) return machineIndexes.get(catalogs.machines);
  const lookup = new Map(base);
  Object.entries(catalogs.machines).forEach(([key, machine]) => {
    if (!machine || typeof machine !== 'object') return;
    const id = String(machine.id || key || '').trim();
    if (!id) return;
    addMachineEntry(lookup, id, machine, true);
  });
  machineIndexes.set(catalogs.machines, lookup);
  return lookup;
};

const machineRank = (entry) => {
  if (entry.key === 'general') return 0;
  // Una máquina genérica ("Machine") cede ante "Ad-hoc" (sin asignar) y,
  // por supuesto, ante una máquina específica.
  if (GENERIC_MACHINE_IDS.has(entry.id) || GENERIC_MACHINE_IDS.has(entry.key)) return 1;
  if (entry.key === 'sin_asignar') return 2;
  return 3;
};

const normalizeMachineCandidate = (value, exerciseName) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const normalized = normalizeCatalogKey(raw);
  const canonicalName = normalizeCatalogKey(exerciseName);
  if (!normalized) return '';
  if (canonicalName && normalized === canonicalName) return '';
  if (canonicalName && normalized.startsWith(`${canonicalName}_`)) {
    return normalized.slice(canonicalName.length + 1);
  }
  return normalized;
};

const resolveMachineCandidate = (value, lookup, displayValue) => {
  const normalized = normalizeCatalogKey(value);
  if (!normalized) return null;
  if (GENERAL_MACHINE_KEYS.has(normalized)) {
    return { id: null, key: 'general', name: 'General', equipment_csv: '', generic: true };
  }
  if (UNASSIGNED_MACHINE_KEYS.has(normalized)) {
    return { id: null, key: 'sin_asignar', name: 'Máquina sin asignar', equipment_csv: '', generic: true };
  }

  const exact = lookup.get(normalized);
  if (exact) return { ...exact, generic: false };

  // Datos legacy guardaban `machine_name` como "Press de pecho Hammer
  // Strength". Buscamos el nombre de máquina más largo dentro del texto.
  let best = null;
  lookup.forEach((entry, key) => {
    if (key.length < 4 || !normalized.includes(key)) return;
    // "Máquina A" no debe colapsar con la máquina genérica "Máquina".
    if (GENERIC_MACHINE_IDS.has(entry.id) || GENERIC_MACHINE_IDS.has(entry.key)) return;
    if (!best || key.length > best.matchLength) best = { entry, matchLength: key.length };
  });
  if (best) return { ...best.entry, generic: false };

  const display = String(displayValue || value).trim();
  return { id: null, key: normalized, name: display, equipment_csv: display, generic: false };
};

/**
 * Resuelve la máquina de un ejercicio a una entrada estable del catálogo.
 * @param {object|string} ref - Ejercicio o valor de máquina.
 * @param {object} catalogs - `db.catalogs` opcional.
 * @returns {{id: string|null, key: string, name: string, equipment_csv: string, generic: boolean}}
 */
export function resolveMachine(ref, catalogs = null) {
  const lookup = getMachineLookup(catalogs);
  const exercise = ref && typeof ref === 'object' ? ref : null;
  const exerciseName = exercise ? (exercise.name || '') : '';
  const candidates = [];

  if (exercise) {
    if (exercise.machine_id === 'general') return { id:null, key:'general', name:'General', equipment_csv:'', generic:true };
    if (exercise.machine_id && lookup.has(exercise.machine_id)) return { ...lookup.get(exercise.machine_id), generic:false };
    if (exercise.equipment_csv_name) candidates.push(exercise.equipment_csv_name);
    if (exercise.machine_name) candidates.push(exercise.machine_name);
  } else if (ref !== null && ref !== undefined) {
    candidates.push(ref);
  }

  const resolved = candidates
    .map((raw) => {
      const normalized = normalizeMachineCandidate(raw, exerciseName);
      return normalized ? resolveMachineCandidate(normalized, lookup, raw) : null;
    })
    .filter(Boolean);

  if (resolved.length === 0) {
    return { id: null, key: 'general', name: 'General', equipment_csv: '', generic: true };
  }

  let winner = resolved[0];
  for (let i = 1; i < resolved.length; i += 1) {
    if (machineRank(resolved[i]) > machineRank(winner)) winner = resolved[i];
  }
  return winner;
}

export function resolveMachineKey(ref, catalogs = null) {
  return resolveMachine(ref, catalogs).key;
}

/**
 * ¿La entrada sigue sin máquina asignada (legacy "Ad-hoc")?
 * @param {object|string} ref
 * @param {object} catalogs
 * @returns {boolean}
 */
export function isUnassignedMachine(ref, catalogs = null) {
  return resolveMachine(ref, catalogs).key === 'sin_asignar';
}

/**
 * Construye la clave de variante a partir de un ejercicio completo.
 * Prioriza `canonical_exercise_id`; si falta, usa `exercise_id` (datos viejos).
 * @param {object} exercise
 * @param {object} catalogs
 * @returns {string}
 */
export function buildVariantKeyForExercise(exercise, catalogs = null) {
  const ref = exercise && typeof exercise === 'object' ? exercise : {};
  const rawCanonical = ref.canonical_exercise_id || ref.exercise_id || '';
  let canonical = normalizeExerciseId(rawCanonical);
  if (!canonical) canonical = normalizeCatalogKey(ref.name);
  if (!canonical) canonical = 'ejercicio';
  if (/\s/.test(canonical)) canonical = normalizeCatalogKey(canonical);

  const machine = resolveMachine(ref, catalogs);
  const linked = key => Object.hasOwn(catalogs?.library?.links || {},key) ? catalogs.library.links[key] : key;
  if (!machine.key || machine.key === 'general') return linked(canonical);
  if (ref.machine_id && ref.canonical_exercise_id) return linked(canonical + '-' + machine.key);

  const canonicalLower = canonical.toLowerCase();
  const machineAliases = [machine.key, machine.id, machine.name]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());
  if (machineAliases.some((value) => canonicalLower.includes(value))) return linked(canonical);

  return linked(`${canonical}-${machine.key}`);
}

/**
 * Construye una clave estable para analytics basada en ejercicio canónico + máquina.
 * @param {string} exerciseId - El exercise_id original
 * @param {string|object} machineRef - ID/nombre de máquina o ejercicio completo
 * @param {object} catalogs - Catálogos personalizados opcionales
 * @returns {string} Una clave estable como "press_pecho-hammer_strength"
 */
export function buildVariantKey(exerciseId, machineRef, catalogs = null) {
  const ref = machineRef && typeof machineRef === 'object'
    ? { ...machineRef, exercise_id: exerciseId }
    : { exercise_id: exerciseId, equipment_csv_name: machineRef };
  return buildVariantKeyForExercise(ref, catalogs);
}

/**
 * Compatibilidad con llamadas antiguas. Ahora delega en la identidad nueva.
 */
export function buildExerciseKey(exerciseId, machineId) {
  return buildVariantKey(exerciseId, machineId);
}

const catalogTimestamp = () => new Date().toISOString();

const customCollections = (catalogs) => {
  if (!catalogs || typeof catalogs !== 'object') throw new Error('Catálogos no disponibles');
  if (!catalogs.exercises || typeof catalogs.exercises !== 'object' || Array.isArray(catalogs.exercises)) {
    catalogs.exercises = {};
  }
  if (!catalogs.machines || typeof catalogs.machines !== 'object' || Array.isArray(catalogs.machines)) {
    catalogs.machines = {};
  }
  return catalogs;
};

const baseExerciseEntry = (id, entry) => ({
  id,
  name: entry.name,
  group: entry.group || '',
  pattern: entry.pattern || '',
  custom: false
});

const baseMachineEntry = (id, entry) => ({
  id,
  name: entry.name,
  equipment_csv: entry.equipment_csv || entry.name,
  custom: false
});

const customEntry = (id, entry) => ({
  ...entry,
  id,
  custom: entry.custom !== false
});

/**
 * Lista los ejercicios seleccionables (base + personalizados), sin duplicar IDs.
 * @param {object} catalogs
 * @returns {Array<{id:string,name:string,group:string,pattern:string,custom:boolean}>}
 */
export function listExerciseCatalog(catalogs = null) {
  const list = [];
  const seen = new Set();
  Object.entries(EXERCISE_CATALOG).forEach(([id, entry]) => {
    if (seen.has(id)) return;
    seen.add(id);
    list.push(baseExerciseEntry(id, entry));
  });
  const custom = catalogs?.exercises;
  if (custom && typeof custom === 'object' && !Array.isArray(custom)) {
    Object.entries(custom).forEach(([key, entry]) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const id = String(entry.id || key || '').trim();
      if (!id || seen.has(id) || Object.prototype.hasOwnProperty.call(EXERCISE_CATALOG, id)) return;
      seen.add(id);
      list.push(customEntry(id, entry));
    });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

/**
 * Lista las máquinas seleccionables (base + personalizadas), sin duplicar IDs.
 * @param {object} catalogs
 * @returns {Array<{id:string,name:string,equipment_csv:string,custom:boolean}>}
 */
export function listMachineCatalog(catalogs = null) {
  const list = [];
  const seen = new Set();
  Object.entries(MACHINE_CATALOG).forEach(([id, entry]) => {
    if (seen.has(id)) return;
    seen.add(id);
    list.push(baseMachineEntry(id, entry));
  });
  const custom = catalogs?.machines;
  if (custom && typeof custom === 'object' && !Array.isArray(custom)) {
    Object.entries(custom).forEach(([key, entry]) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const id = String(entry.id || key || '').trim();
      if (!id || seen.has(id) || Object.prototype.hasOwnProperty.call(MACHINE_CATALOG, id)) return;
      seen.add(id);
      list.push(customEntry(id, entry));
    });
  }
  return list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function findExerciseEntry(id, catalogs = null) {
  const key = String(id || '').trim();
  if (!key) return null;
  if (EXERCISE_CATALOG[key]) return baseExerciseEntry(key, EXERCISE_CATALOG[key]);
  const entry = catalogs?.exercises?.[key];
  return entry && typeof entry === 'object' ? customEntry(key, entry) : null;
}

export function findMachineEntry(id, catalogs = null) {
  const key = String(id || '').trim();
  if (!key) return null;
  if (MACHINE_CATALOG[key]) return baseMachineEntry(key, MACHINE_CATALOG[key]);
  const entry = catalogs?.machines?.[key];
  return entry && typeof entry === 'object' ? customEntry(key, entry) : null;
}

const findDuplicateEntry = (catalog, name) => {
  const normalized = normalizeCatalogKey(name);
  if (!normalized) return null;
  return catalog.find((entry) => normalizeCatalogKey(entry.name) === normalized) || null;
};

const uniqueCustomId = (prefix, slug, baseCatalog, customCatalog) => {
  slug = slug.slice(0, 52);
  let id = `${prefix}${slug}`;
  let suffix = 2;
  while (Object.prototype.hasOwnProperty.call(baseCatalog, id)
    || Object.prototype.hasOwnProperty.call(customCatalog, id)) {
    id = `${prefix}${slug}_${suffix}`;
    suffix += 1;
  }
  return id;
};

/**
 * Crea (o reutiliza por nombre normalizado) un ejercicio personalizado.
 * @param {string} name
 * @param {string} group
 * @param {string} pattern
 * @param {object} catalogs - `db.catalogs` mutable
 * @returns {{entry:object,created:boolean}}
 */
export function createCustomExercise(name, group = '', pattern = '', catalogs = null) {
  const cleanName = String(name || '').trim();
  const slug = normalizeCatalogKey(cleanName);
  if (!cleanName || !slug) throw new Error('Nombre del ejercicio obligatorio');
  const store = customCollections(catalogs);
  const baseDuplicate = findDuplicateEntry(listExerciseCatalog(catalogs).filter(entry => !entry.custom), cleanName);
  if (baseDuplicate) return { entry: baseDuplicate, created: false };

  const customDuplicate = findDuplicateEntry(listExerciseCatalog(catalogs).filter(entry => entry.custom), cleanName);
  if (customDuplicate) return { entry: customDuplicate, created: false };

  const id = uniqueCustomId('custom_', slug, EXERCISE_CATALOG, store.exercises);
  if (Object.keys(store.exercises).length >= 500) throw new Error('Límite de 500 ejercicios personales.');
  const now = catalogTimestamp();
  const entry = {
    id,
    name: cleanName.slice(0, 100),
    group: String(group || '').trim().slice(0, 50),
    pattern: String(pattern || '').trim().slice(0, 50),
    custom: true,
    created_at: now,
    modified_at: now
  };
  store.exercises[id] = entry;
  return { entry, created: true };
}

/**
 * Crea (o reutiliza por nombre normalizado) una máquina personalizada.
 * @param {string} name
 * @param {object} catalogs - `db.catalogs` mutable
 * @returns {{entry:object,created:boolean}}
 */
export function createCustomMachine(name, catalogs = null) {
  const cleanName = String(name || '').trim();
  const slug = normalizeCatalogKey(cleanName);
  if (!cleanName || !slug) throw new Error('Nombre de la máquina obligatorio');
  if (GENERAL_MACHINE_KEYS.has(slug)) throw new Error('Usa la opción "Sin máquina"');
  if (UNASSIGNED_MACHINE_KEYS.has(slug)) throw new Error('Nombre de máquina no válido');
  const store = customCollections(catalogs);
  const baseDuplicate = findDuplicateEntry(listMachineCatalog(catalogs).filter(entry => !entry.custom), cleanName);
  if (baseDuplicate) return { entry: baseDuplicate, created: false };

  const customDuplicate = findDuplicateEntry(listMachineCatalog(catalogs).filter(entry => entry.custom), cleanName);
  if (customDuplicate) return { entry: customDuplicate, created: false };

  if (Object.keys(store.machines).length >= 200) throw new Error('Límite de 200 máquinas personales.');
  const id = uniqueCustomId('custom_', slug, MACHINE_CATALOG, store.machines);
  const now = catalogTimestamp();
  const entry = {
    id,
    name: cleanName.slice(0, 100),
    equipment_csv: cleanName.slice(0, 100),
    custom: true,
    created_at: now,
    modified_at: now
  };
  store.machines[id] = entry;
  machineIndexes.delete(store.machines);
  return { entry, created: true };
}

/**
 * Normaliza una clave de variante ya persistida (temporadas, filtros).
 * @param {string} key
 * @returns {string}
 */
export function normalizeVariantKey(key) {
  const raw = String(key || '').trim();
  if (!raw) return '';
  const parts = raw.split('-').map((part) => normalizeCatalogKey(part)).filter(Boolean);
  if (parts.length === 0) return '';
  const last = parts[parts.length - 1];
  if (last === 'general' || last === 'sin_maquina') {
    return parts.slice(0, -1).join('-') || raw;
  }
  if (last === 'ad_hoc' || last === 'adhoc') parts[parts.length - 1] = 'sin_asignar';
  if (last === 'maquina') parts[parts.length - 1] = 'machine';
  return parts.join('-');
}

/**
 * Obtiene la información canónica de un ejercicio (base o personalizado).
 * @param {string} exerciseId - El exercise_id (puede ser legacy o canónico)
 * @param {object} catalogs - Catálogos personalizados opcionales
 * @returns {object|null} El objeto del catálogo o null si no existe
 */
export function getCanonicalExercise(exerciseId, catalogs = null) {
  const canonical = normalizeExerciseId(exerciseId);
  const base = EXERCISE_CATALOG[canonical];
  if (base) return base;
  const custom = catalogs && catalogs.exercises ? catalogs.exercises[canonical] : null;
  return custom || null;
}

/**
 * Normaliza el nombre de visualización de un ejercicio.
 * Aplica capitalización consistente y elimina calificadores del nombre.
 * @param {string} name - El nombre original
 * @returns {string} El nombre normalizado para display
 */
export function normalizeDisplayName(name) {
  if (!name) return '';
  let cleaned = String(name).trim();
  // Eliminar prefijos [OPCIONAL], [VOLUNTARIO]
  cleaned = cleaned.replace(/^\[(?:OPCIONAL|VOLUNTARIO)(?:\s*-\s*ANTEBRAZO)?\]\s*/i, '');
  // Capitalizar primera letra de cada oración
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return cleaned;
}

/**
 * [E.5] Índice inverso `equipment_csv en minúsculas -> nombre canónico`.
 * Se construye una sola vez: antes cada ejercicio importado recorría todo
 * MACHINE_CATALOG y re-hacía `toLowerCase()` en cada entrada.
 * @type {Map<string, string>|null}
 */
let equipmentCsvLookup = null;

const getEquipmentCsvLookup = () => {
  if (!equipmentCsvLookup) {
    equipmentCsvLookup = new Map();
    for (const machine of Object.values(MACHINE_CATALOG)) {
      const key = String(machine.equipment_csv).toLowerCase();
      // Primera coincidencia gana: mismo criterio que el bucle original.
      if (!equipmentCsvLookup.has(key)) equipmentCsvLookup.set(key, machine.equipment_csv);
    }
  }
  return equipmentCsvLookup;
};

/**
 * Normaliza el equipment_csv_name usando el catálogo de máquinas.
 * @param {string} equipment - El equipment_csv_name original
 * @returns {string} El nombre normalizado del catálogo
 */
export function normalizeEquipmentCsv(equipment) {
  if (!equipment) return '';
  const normalized = String(equipment).trim();
  return getEquipmentCsvLookup().get(normalized.toLowerCase()) || normalized;
}

/**
 * Función principal de normalización de un ejercicio completo.
 * Normaliza exercise_id, name, equipment_csv_name y machine_name.
 * @param {object} exercise - El objeto ejercicio del backup
 * @returns {object} Una copia del ejercicio con campos normalizados
 */
export function normalizeExercise(exercise) {
  if (!exercise || typeof exercise !== 'object') return exercise;

  const rawId = exercise.exercise_id || '';
  const canonicalId = normalizeExerciseId(exercise.canonical_exercise_id || rawId);
  const canonical = EXERCISE_CATALOG[canonicalId];

  return {
    ...exercise,
    exercise_id: normalizeExerciseId(rawId),
    canonical_exercise_id: canonicalId || null,
    name: canonical ? canonical.name : normalizeDisplayName(exercise.name),
    equipment_csv_name: normalizeEquipmentCsv(exercise.equipment_csv_name),
    machine_name: canonical
      ? `${canonical.name} ${exercise.machine_name || ''}`.trim()
      : exercise.machine_name
  };
}
