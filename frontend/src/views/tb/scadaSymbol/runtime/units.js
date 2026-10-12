///
/// Copyright © 2016-2025 The Thingsboard Authors
///
/// Licensed under the Apache License, Version 2.0 (the "License");
/// you may not use this file except in compliance with the License.
/// You may obtain a copy of the License at
///
///     http://www.apache.org/licenses/LICENSE-2.0
///
/// Unless required by applicable law or agreed to in writing, software
/// distributed under the License is distributed on an "AS IS" BASIS,
/// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
/// See the License for the specific language governing permissions and
/// limitations under the License.
///

// 从本仓库原生单位表与换算器构建；无额外生产依赖。
(() => {
  // ../backend/ui-ngx/src/app/shared/models/units/absorbed-dose-rate.ts
  var METRIC = {
    units: {
      "Gy/s": {
        name: "unit.gy-per-second",
        tags: ["radiation dose rate"],
        to_anchor: 1
      }
    }
  };
  var measure = {
    METRIC
  };
  var absorbed_dose_rate_default = measure;

  // ../backend/ui-ngx/src/app/shared/models/units/acceleration.ts
  var METRIC2 = {
    ratio: 3.28084,
    units: {
      "g\u2080": {
        name: "unit.g-force",
        tags: ["gravity", "load"],
        to_anchor: 9.80665
      },
      "m/s\xB2": {
        name: "unit.meters-per-second-squared",
        tags: ["peak to peak", "root mean square (RMS)", "vibration"],
        to_anchor: 1
      },
      Gal: {
        name: "unit.gal",
        tags: ["gravity", "g-force"],
        to_anchor: 1
      },
      "km/h\xB2": {
        name: "unit.kilometer-per-hour-squared",
        tags: ["rate of change of velocity"],
        to_anchor: 1 / 12960
      }
    }
  };
  var IMPERIAL = {
    ratio: 1 / 3.28084,
    units: {
      "ft/s\xB2": {
        name: "unit.foot-per-second-squared",
        tags: ["rate of change of velocity"],
        to_anchor: 1
      }
    }
  };
  var measure2 = {
    METRIC: METRIC2,
    IMPERIAL
  };
  var acceleration_default = measure2;

  // ../backend/ui-ngx/src/app/shared/models/units/acidity.ts
  var METRIC3 = {
    units: {
      pH: {
        name: "unit.ph-level",
        tags: ["alkalinity", "neutral", "acid", "base", "soil pH", "water quality", "water pH"],
        to_anchor: 1
      }
    }
  };
  var measure3 = {
    METRIC: METRIC3
  };
  var acidity_default = measure3;

  // ../backend/ui-ngx/src/app/shared/models/units/air-quality-index.ts
  var METRIC4 = {
    units: {
      aqi: {
        name: "unit.aqi",
        tags: ["pollutant concentration"],
        to_anchor: 1
      }
    }
  };
  var measure4 = {
    METRIC: METRIC4
  };
  var air_quality_index_default = measure4;

  // ../backend/ui-ngx/src/app/shared/models/units/amount-of-substance.ts
  var METRIC5 = {
    units: {
      mol: {
        name: "unit.mole",
        tags: ["chemical amount"],
        to_anchor: 1
      },
      nmol: {
        name: "unit.nanomole",
        tags: ["chemical amount"],
        to_anchor: 1e-9
      },
      \u03BCmol: {
        name: "unit.micromole",
        tags: ["chemical amount"],
        to_anchor: 1e-6
      },
      mmol: {
        name: "unit.millimole",
        tags: ["chemical amount"],
        to_anchor: 1e-3
      },
      kmol: {
        name: "unit.kilomole",
        tags: ["chemical amount"],
        to_anchor: 1e3
      }
    }
  };
  var measure5 = {
    METRIC: METRIC5
  };
  var amount_of_substance_default = measure5;

  // ../backend/ui-ngx/src/app/shared/models/units/angle.ts
  var METRIC6 = {
    units: {
      rad: {
        name: "unit.rad",
        tags: ["radians"],
        to_anchor: 180 / Math.PI
      },
      deg: {
        name: "unit.degree",
        tags: ["degrees"],
        to_anchor: 1
      },
      grad: {
        name: "unit.gradian",
        tags: ["grades"],
        to_anchor: 9 / 10
      },
      arcmin: {
        name: "unit.arcminute",
        tags: ["arcminutes"],
        to_anchor: 1 / 60
      },
      arcsec: {
        name: "unit.arcsecond",
        tags: ["arcseconds"],
        to_anchor: 1 / 3600
      },
      mrad: {
        name: "unit.milliradian",
        tags: ["military angle", "angular mil", "mil"],
        to_anchor: 9 / (50 * Math.PI)
      },
      rev: {
        name: "unit.revolution",
        tags: ["full circle", "complete turn"],
        to_anchor: 360
      }
    }
  };
  var measure6 = {
    METRIC: METRIC6
  };
  var angle_default = measure6;

  // ../backend/ui-ngx/src/app/shared/models/units/angular-acceleration.ts
  var METRIC7 = {
    ratio: 30 / Math.PI,
    units: {
      "rad/s\xB2": {
        name: "unit.radian-per-second-squared",
        tags: ["rotation rate of change"],
        to_anchor: 1
      }
    }
  };
  var IMPERIAL2 = {
    ratio: Math.PI / 30,
    units: {
      "rpm/s": {
        name: "unit.revolutions-per-minute-per-second",
        tags: ["rotation rate of change"],
        to_anchor: 1
      }
    }
  };
  var measure7 = {
    METRIC: METRIC7,
    IMPERIAL: IMPERIAL2
  };
  var angular_acceleration_default = measure7;

  // ../backend/ui-ngx/src/app/shared/models/units/area.ts
  var METRIC8 = {
    ratio: 10.7639,
    units: {
      "mm\xB2": {
        name: "unit.square-millimeter",
        tags: ["lot", "zone", "space", "region", "square millimeters", "sq-mm"],
        to_anchor: 1 / 1e6
      },
      "cm\xB2": {
        name: "unit.square-centimeter",
        tags: ["lot", "zone", "space", "region", "square centimeters", "sq-cm"],
        to_anchor: 1 / 1e4
      },
      "m\xB2": {
        name: "unit.square-meter",
        tags: ["lot", "zone", "space", "region", "square meters", "sq-m"],
        to_anchor: 1
      },
      a: {
        name: "unit.are",
        tags: ["land measurement"],
        to_anchor: 100
      },
      ha: {
        name: "unit.hectare",
        tags: ["lot", "zone", "space", "region", "hectares"],
        to_anchor: 1e4
      },
      "km\xB2": {
        name: "unit.square-kilometer",
        tags: ["lot", "zone", "space", "region", "square kilometers", "sq-km"],
        to_anchor: 1e6
      },
      barn: {
        name: "unit.barn",
        tags: ["cross-sectional area", "particle physics", "nuclear physics"],
        to_anchor: 1e-28
      }
    }
  };
  var IMPERIAL3 = {
    ratio: 1 / 10.7639,
    units: {
      "in\xB2": {
        name: "unit.square-inch",
        tags: ["lot", "zone", "space", "region", "square inches", "sq-in"],
        to_anchor: 1 / 144
      },
      "yd\xB2": {
        name: "unit.square-yard",
        tags: ["lot", "zone", "space", "region", "square yards", "sq-yd"],
        to_anchor: 9
      },
      "ft\xB2": {
        name: "unit.square-foot",
        tags: ["lot", "zone", "space", "region", "square feet", "sq-ft"],
        to_anchor: 1
      },
      ac: {
        name: "unit.acre",
        tags: ["lot", "zone", "space", "region", "acres", "a"],
        to_anchor: 43560
      },
      "ml\xB2": {
        name: "unit.square-mile",
        tags: ["lot", "zone", "space", "region", "square mile", "sq-mi"],
        to_anchor: 27878400
      },
      cin: {
        name: "unit.circular-inch",
        tags: ["circular measurement", "circin"],
        to_anchor: Math.PI / 576
      }
    }
  };
  var measure8 = {
    METRIC: METRIC8,
    IMPERIAL: IMPERIAL3
  };
  var area_default = measure8;

  // ../backend/ui-ngx/src/app/shared/models/units/area-density.ts
  var METRIC9 = {
    units: {
      "kg/m\xB2": {
        name: "unit.kilogram-per-square-meter",
        tags: ["surface density", "mass per unit area"],
        to_anchor: 1
      }
    }
  };
  var measure9 = {
    METRIC: METRIC9
  };
  var area_density_default = measure9;

  // ../backend/ui-ngx/src/app/shared/models/units/capacitance.ts
  var METRIC10 = {
    units: {
      F: {
        name: "unit.farad",
        tags: ["electric capacitance"],
        to_anchor: 1
      },
      mF: {
        name: "unit.millifarad",
        tags: ["electric capacitance"],
        to_anchor: 1e-3
      },
      \u03BCF: {
        name: "unit.microfarad",
        tags: ["electric capacitance"],
        to_anchor: 1e-6
      },
      nF: {
        name: "unit.nanofarad",
        tags: ["electric capacitance"],
        to_anchor: 1e-9
      },
      pF: {
        name: "unit.picofarad",
        tags: ["electric capacitance"],
        to_anchor: 1e-12
      },
      kF: {
        name: "unit.kilofarad",
        tags: ["electric capacitance"],
        to_anchor: 1e3
      },
      MF: {
        name: "unit.megafarad",
        tags: ["electric capacitance"],
        to_anchor: 1e6
      },
      GF: {
        name: "unit.gigafarad",
        tags: ["electric capacitance"],
        to_anchor: 1e9
      },
      TF: {
        name: "unit.terfarad",
        tags: ["electric capacitance"],
        to_anchor: 1e12
      }
    }
  };
  var measure10 = {
    METRIC: METRIC10
  };
  var capacitance_default = measure10;

  // ../backend/ui-ngx/src/app/shared/models/units/catalytic-activity.ts
  var METRIC11 = {
    units: {
      kat: {
        name: "unit.katal",
        tags: ["catalytic activity", "enzyme activity"],
        to_anchor: 1
      }
    }
  };
  var measure11 = {
    METRIC: METRIC11
  };
  var catalytic_activity_default = measure11;

  // ../backend/ui-ngx/src/app/shared/models/units/catalytic-concentration.ts
  var METRIC12 = {
    units: {
      "kat/m\xB3": {
        name: "unit.katal-per-cubic-metre",
        tags: ["enzyme concentration"],
        to_anchor: 1
      }
    }
  };
  var measure12 = {
    METRIC: METRIC12
  };
  var catalytic_concentration_default = measure12;

  // ../backend/ui-ngx/src/app/shared/models/units/charge.ts
  var METRIC13 = {
    units: {
      c: {
        name: "unit.coulomb",
        tags: ["electricity", "electrostatics"],
        to_anchor: 1
      },
      mC: {
        name: "unit.millicoulomb",
        tags: ["electricity", "electrostatics"],
        to_anchor: 1 / 1e3
      },
      \u03BCC: {
        name: "unit.microcoulomb",
        tags: ["electricity", "electrostatics"],
        to_anchor: 1 / 1e6
      },
      nC: {
        name: "unit.nanocoulomb",
        tags: ["electricity", "electrostatics"],
        to_anchor: 1e-9
      },
      pC: {
        name: "unit.picocoulomb",
        tags: ["electricity", "electrostatics"],
        to_anchor: 1e-12
      },
      mAh: {
        name: "unit.milliampere-hour",
        tags: ["electric current", "current flow", "electric charge", "current capacity", "flow of electricity", "electrical flow", "milliampere-hours"],
        to_anchor: 3.6
      },
      Ah: {
        name: "unit.ampere-hours",
        tags: ["electric current", "current flow", "electric charge", "current capacity", "flow of electricity", "electrical flow", "ampere"],
        to_anchor: 3600
      },
      kAh: {
        name: "unit.kiloampere-hours",
        tags: ["electric current", "current flow", "electric charge", "current capacity", "flow of electricity", "electrical flow", "kiloampere-hours"],
        to_anchor: 36e5
      }
    }
  };
  var measure13 = {
    METRIC: METRIC13
  };
  var charge_default = measure13;

  // ../backend/ui-ngx/src/app/shared/models/units/current-density.ts
  var METRIC14 = {
    units: {
      "\xB5A/cm\xB2": {
        name: "unit.microampere-per-square-centimeter",
        tags: ["current per unit area"],
        to_anchor: 1e4
      },
      "A/m\xB2": {
        name: "unit.ampere-per-square-meter",
        tags: ["current per unit area"],
        to_anchor: 1
      }
    }
  };
  var measure14 = {
    METRIC: METRIC14
  };
  var current_density_default = measure14;

  // ../backend/ui-ngx/src/app/shared/models/units/data-transfer-rate.ts
  var METRIC15 = {
    units: {
      bps: {
        name: "unit.bit-per-second",
        to_anchor: 1
      },
      kbps: {
        name: "unit.kilobit-per-second",
        to_anchor: 1e3
      },
      Mbps: {
        name: "unit.megabit-per-second",
        to_anchor: 1e6
      },
      Gbps: {
        name: "unit.gigabit-per-second",
        to_anchor: 1e9
      },
      Tbps: {
        name: "unit.terabit-per-second",
        to_anchor: 1e12
      },
      "B/s": {
        name: "unit.byte-per-second",
        to_anchor: 8
      },
      "KB/s": {
        name: "unit.kilobyte-per-second",
        to_anchor: 8e3
      },
      "MB/s": {
        name: "unit.megabyte-per-second",
        to_anchor: 8e6
      },
      "GB/s": {
        name: "unit.gigabyte-per-second",
        to_anchor: 8e9
      }
    }
  };
  var measure15 = {
    METRIC: METRIC15
  };
  var data_transfer_rate_default = measure15;

  // ../backend/ui-ngx/src/app/shared/models/units/density.ts
  var METRIC16 = {
    ratio: 0.062428,
    units: {
      "kg/m\xB3": {
        name: "unit.kilogram-per-cubic-meter",
        tags: ["mass per unit volume"],
        to_anchor: 1
      },
      "g/cm\xB3": {
        name: "unit.gram-per-cubic-centimeter",
        tags: ["mass per unit volume"],
        to_anchor: 1e3
      },
      "mg/dL": {
        name: "unit.milligrams-per-deciliter",
        tags: ["glucose", "blood sugar", "glucose level", "concentration"],
        to_anchor: 0.01
      },
      "g/m\xB3": {
        name: "unit.gram-per-cubic-meter",
        tags: ["humidity", "moisture", "absolute humidity", "concentration"],
        to_anchor: 1e-3
      },
      "mg/L": {
        name: "unit.mg-per-liter",
        tags: ["dissolved oxygen", "water quality", "mg/L", "concentration"],
        to_anchor: 1e-3
      },
      "mg/mL": {
        name: "unit.milligram-per-milliliter",
        tags: ["mass per unit volume", "concentration"],
        to_anchor: 1
      },
      "mg/m\xB3": {
        name: "unit.milligram-per-cubic-meter",
        tags: ["mass per unit volume", "concentration"],
        to_anchor: 1e-6
      },
      "\xB5g/m\xB3": {
        name: "unit.micrograms-per-cubic-meter",
        tags: ["coarse particulate matter", "pm10", "fine particulate matter", "pm2.5", "aqi", "air quality", "total volatile organic compounds", "tvoc", "concentration"],
        to_anchor: 1e-9
      }
    }
  };
  var IMPERIAL4 = {
    ratio: 1 / 0.062428,
    units: {
      "lb/ft\xB3": {
        name: "unit.pound-per-cubic-foot",
        tags: ["mass per unit volume"],
        to_anchor: 1
      },
      "oz/in\xB3": {
        name: "unit.ounces-per-cubic-inch",
        tags: ["mass per unit volume"],
        to_anchor: 1728
      },
      "ton/yd\xB3": {
        name: "unit.tons-per-cubic-yard",
        tags: ["mass per unit volume"],
        to_anchor: 74.074
      }
    }
  };
  var measure16 = {
    METRIC: METRIC16,
    IMPERIAL: IMPERIAL4
  };
  var density_default = measure16;

  // ../backend/ui-ngx/src/app/shared/models/units/digital.ts
  var METRIC17 = {
    units: {
      bit: {
        name: "unit.bit",
        tags: ["data", "binary digit", "information"],
        to_anchor: 0.125
      },
      B: {
        name: "unit.byte",
        tags: ["data", "information", "storage", "memory"],
        to_anchor: 1
      },
      KB: {
        name: "unit.kilobyte",
        tags: ["data"],
        to_anchor: 1024
      },
      MB: {
        name: "unit.megabyte",
        tags: ["data"],
        to_anchor: 1024 ** 2
      },
      GB: {
        name: "unit.gigabyte",
        tags: ["data"],
        to_anchor: 1024 ** 3
      },
      TB: {
        name: "unit.terabyte",
        tags: ["data"],
        to_anchor: 1024 ** 4
      },
      PB: {
        name: "unit.petabyte",
        tags: ["data"],
        to_anchor: 1024 ** 5
      },
      EB: {
        name: "unit.exabyte",
        tags: ["data"],
        to_anchor: 1024 ** 6
      },
      ZB: {
        name: "unit.zettabyte",
        tags: ["data"],
        to_anchor: 1024 ** 7
      },
      YB: {
        name: "unit.yottabyte",
        tags: ["data"],
        to_anchor: 1024 ** 8
      }
    }
  };
  var measure17 = {
    METRIC: METRIC17
  };
  var digital_default = measure17;

  // ../backend/ui-ngx/src/app/shared/models/units/dimension-ratio.ts
  var METRIC18 = {
    units: {
      "%": {
        name: "unit.percent",
        tags: ["power source", "state of charge (SoC)", "battery", "battery level", "level", "humidity", "moisture", "relative humidity", "water content", "soil moisture", "irrigation", "water in soil", "soil water content", "VWC", "Volumetric Water Content", "Total Harmonic Distortion", "THD", "power quality", "UV Transmittance", "capacity"],
        to_anchor: 1
      },
      "m/m": {
        name: "unit.meter-per-meter",
        tags: ["ratio of length to length"],
        to_anchor: 1
      }
    }
  };
  var measure18 = {
    METRIC: METRIC18
  };
  var dimension_ratio_default = measure18;

  // ../backend/ui-ngx/src/app/shared/models/units/dynamic-viscosity.ts
  var METRIC19 = {
    ratio: 2419.0883293091,
    units: {
      "Pa\xB7s": {
        name: "unit.pascal-second",
        tags: ["fluid mechanics"],
        to_anchor: 1
      },
      cP: {
        name: "unit.centipoise",
        tags: ["fluid mechanics"],
        to_anchor: 1e-3
      },
      P: {
        name: "unit.poise",
        tags: ["fluid mechanics"],
        to_anchor: 0.1
      },
      "N\xB7s/m\xB2": {
        name: "unit.newton-second-per-square-meter",
        tags: ["fluid mechanics"],
        to_anchor: 1
      },
      "dyn\xB7s/cm\xB2": {
        name: "unit.dyne-second-per-square-centimeter",
        tags: ["fluid mechanics"],
        to_anchor: 0.1
      },
      "kg/(m\xB7s)": {
        name: "unit.kilogram-per-meter-second",
        tags: ["fluid mechanics"],
        to_anchor: 1
      }
    }
  };
  var IMPERIAL5 = {
    ratio: 41337887e-11,
    units: {
      "lb/(ft\xB7h)": {
        name: "unit.pound-per-foot-hour",
        tags: ["fluid mechanics"],
        to_anchor: 1
      }
    }
  };
  var measure19 = {
    METRIC: METRIC19,
    IMPERIAL: IMPERIAL5
  };
  var dynamic_viscosity_default = measure19;

  // ../backend/ui-ngx/src/app/shared/models/units/earthquake-magnitude.ts
  var METRIC20 = {
    units: {
      richter: {
        name: "unit.richter-scale",
        tags: ["seismic activity"],
        to_anchor: 1
      }
    }
  };
  var measure20 = {
    METRIC: METRIC20
  };
  var earthquake_magnitude_default = measure20;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-charge-density.ts
  var METRIC21 = {
    units: {
      "C/m\xB3": {
        name: "unit.coulomb-per-cubic-meter",
        to_anchor: 1
      }
    }
  };
  var measure21 = {
    METRIC: METRIC21
  };
  var electric_charge_density_default = measure21;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-current.ts
  var METRIC22 = {
    units: {
      A: {
        name: "unit.ampere",
        tags: ["current flow", "flow of electricity", "electrical flow", "amperes", "amperage"],
        to_anchor: 1
      },
      pA: {
        name: "unit.picoampere",
        tags: ["picoamperes"],
        to_anchor: 1e-12
      },
      nA: {
        name: "unit.nanoampere",
        tags: ["nanoamperes"],
        to_anchor: 1e-9
      },
      \u03BCA: {
        name: "unit.microampere",
        tags: ["microamperes"],
        to_anchor: 1e-6
      },
      mA: {
        name: "unit.milliampere",
        tags: ["milliamperes"],
        to_anchor: 1e-3
      },
      kA: {
        name: "unit.kiloampere",
        tags: ["kiloamperes"],
        to_anchor: 1e3
      },
      MA: {
        name: "unit.megaampere",
        tags: ["megaamperes"],
        to_anchor: 1e6
      },
      GA: {
        name: "unit.gigaampere",
        tags: ["gigaamperes"],
        to_anchor: 1e9
      }
    }
  };
  var measure22 = {
    METRIC: METRIC22
  };
  var electric_current_default = measure22;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-dipole-moment.ts
  var METRIC23 = {
    units: {
      "C\xB7m": {
        name: "unit.electric-dipole-moment",
        to_anchor: 1
      },
      D: {
        name: "unit.debye",
        tags: ["polarization"],
        to_anchor: 333564e-35
      }
    }
  };
  var measure23 = {
    METRIC: METRIC23
  };
  var electric_dipole_moment_default = measure23;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-field-strength.ts
  var METRIC24 = {
    units: {
      "V/m": {
        name: "unit.volts-per-meter",
        to_anchor: 1
      },
      "mV/m": {
        name: "unit.millivolts-per-meter",
        to_anchor: 1e-3
      },
      "kV/m": {
        name: "unit.kilovolts-per-meter",
        to_anchor: 1e3
      }
    }
  };
  var measure24 = {
    METRIC: METRIC24
  };
  var electric_field_strength_default = measure24;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-flux.ts
  var METRIC25 = {
    units: {
      "V\xB7m": {
        name: "unit.volt-meter",
        to_anchor: 1
      },
      "kV\xB7m": {
        name: "unit.kilovolt-meter",
        to_anchor: 1e3
      },
      "MV\xB7m": {
        name: "unit.megavolt-meter",
        to_anchor: 1e6
      },
      "\xB5V\xB7m": {
        name: "unit.microvolt-meter",
        to_anchor: 1e-6
      },
      "mV\xB7m": {
        name: "unit.millivolt-meter",
        to_anchor: 1e-3
      },
      "nV\xB7m": {
        name: "unit.nanovolt-meter",
        to_anchor: 1e-9
      }
    }
  };
  var measure25 = {
    METRIC: METRIC25
  };
  var electric_flux_default = measure25;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-permittivity.ts
  var METRIC26 = {
    units: {
      "F/m": {
        name: "unit.farad-per-meter",
        to_anchor: 1
      }
    }
  };
  var measure26 = {
    METRIC: METRIC26
  };
  var electric_permittivity_default = measure26;

  // ../backend/ui-ngx/src/app/shared/models/units/electric-polarizability.ts
  var METRIC27 = {
    units: {
      "C\xB7m\xB2/V": {
        name: "unit.coulomb-per-square-meter-per-volt",
        tags: ["electric field"],
        to_anchor: 1
      }
    }
  };
  var measure27 = {
    METRIC: METRIC27
  };
  var electric_polarizability_default = measure27;

  // ../backend/ui-ngx/src/app/shared/models/units/electrical-conductance.ts
  var METRIC28 = {
    units: {
      S: {
        name: "unit.siemens",
        to_anchor: 1
      },
      mS: {
        name: "unit.millisiemens",
        to_anchor: 1e-3
      },
      \u03BCS: {
        name: "unit.microsiemens",
        to_anchor: 1e-6
      },
      kS: {
        name: "unit.kilosiemens",
        to_anchor: 1e3
      },
      MS: {
        name: "unit.megasiemens",
        to_anchor: 1e6
      },
      GS: {
        name: "unit.gigasiemens",
        to_anchor: 1e9
      }
    }
  };
  var measure28 = {
    METRIC: METRIC28
  };
  var electrical_conductance_default = measure28;

  // ../backend/ui-ngx/src/app/shared/models/units/electrical-conductivity.ts
  var METRIC29 = {
    units: {
      "S/m": {
        name: "unit.siemens-per-meter",
        tags: ["water quality", "soil quality"],
        to_anchor: 1
      },
      "\xB5S/cm": {
        name: "unit.microsiemens-per-centimeter",
        tags: ["water quality", "soil quality"],
        to_anchor: 1e-4
      },
      "mS/m": {
        name: "unit.millisiemens-per-meter",
        tags: ["water quality", "soil quality"],
        to_anchor: 1e-3
      }
    }
  };
  var measure29 = {
    METRIC: METRIC29
  };
  var electrical_conductivity_default = measure29;

  // ../backend/ui-ngx/src/app/shared/models/units/energy.ts
  var METRIC30 = {
    ratio: 1 / 4.184,
    units: {
      Wm: {
        name: "unit.watt-minute",
        to_anchor: 60
      },
      Wh: {
        name: "unit.watt-hour",
        tags: ["energy usage", "power consumption", "energy consumption", "electricity usage"],
        to_anchor: 3600
      },
      mWh: {
        name: "unit.milliwatt-hour",
        to_anchor: 3.6
      },
      kWh: {
        name: "unit.kilowatt-hour",
        tags: ["energy usage", "power consumption", "energy consumption", "electricity usage"],
        to_anchor: 36e5
      },
      MWh: {
        name: "unit.megawatt-hour",
        to_anchor: 36e8
      },
      GWh: {
        name: "unit.gigawatt-hour",
        to_anchor: 36e11
      },
      \u03BCJ: {
        name: "unit.microjoule",
        to_anchor: 1e-6
      },
      mJ: {
        name: "unit.millijoule",
        to_anchor: 1e-3
      },
      J: {
        name: "unit.joule",
        tags: ["joule", "joules", "energy", "work done", "heat", "electricity", "mechanical work"],
        to_anchor: 1
      },
      kJ: {
        name: "unit.kilojoule",
        to_anchor: 1e3
      },
      MJ: {
        name: "unit.megajoule",
        to_anchor: 1e6
      },
      GJ: {
        name: "unit.gigajoule",
        to_anchor: 1e9
      },
      eV: {
        name: "unit.electron-volts",
        tags: ["subatomic particles", "radiation"],
        to_anchor: 1602176634e-28
      }
    }
  };
  var IMPERIAL6 = {
    ratio: 4.184,
    units: {
      cal: {
        name: "unit.small-calorie",
        to_anchor: 1
      },
      Cal: {
        name: "unit.calorie",
        tags: ["food energy"],
        to_anchor: 1e3
      },
      kcal: {
        name: "unit.kilocalorie",
        tags: ["small calorie"],
        to_anchor: 1e3
      },
      BTU: {
        name: "unit.british-thermal-unit",
        tags: ["heat", "work done"],
        to_anchor: 252.1644007218
      },
      MBtu: {
        name: "unit.thousand-british-thermal-unit",
        tags: ["heat", "work done"],
        to_anchor: 252164.4007218
      },
      MMBtu: {
        name: "unit.million-british-thermal-unit",
        tags: ["heat", "work done"],
        to_anchor: 2521644007218e-4
      },
      "ft\xB7lb": {
        name: "unit.foot-pound",
        tags: ["ft\u22C5lbf"],
        to_anchor: 0.32404875717017
      },
      thm: {
        name: "unit.therm",
        tags: ["natural gas consumption", "BTU"],
        to_anchor: 25219021687207e-6
      }
    }
  };
  var measure30 = {
    METRIC: METRIC30,
    IMPERIAL: IMPERIAL6
  };
  var energy_default = measure30;

  // ../backend/ui-ngx/src/app/shared/models/units/energy-density.ts
  var METRIC31 = {
    units: {
      "J/m\xB3": {
        name: "unit.joule-per-cubic-meter",
        to_anchor: 1
      }
    }
  };
  var measure31 = {
    METRIC: METRIC31
  };
  var energy_density_default = measure31;

  // ../backend/ui-ngx/src/app/shared/models/units/force.ts
  var METRIC32 = {
    ratio: 0.224809,
    units: {
      N: {
        name: "unit.newton",
        tags: ["pressure", "push", "pull", "weight"],
        to_anchor: 1
      },
      kN: {
        name: "unit.kilonewton",
        to_anchor: 1e3
      },
      dyn: {
        name: "unit.dyne",
        to_anchor: 1e-5
      }
    }
  };
  var IMPERIAL7 = {
    ratio: 4.44822,
    units: {
      lbf: {
        name: "unit.pound-force",
        to_anchor: 1
      },
      kgf: {
        name: "unit.kilogram-force",
        to_anchor: 2.20462
      },
      klbf: {
        name: "unit.kilopound-force",
        to_anchor: 1e3
      },
      pdl: {
        name: "unit.poundal",
        to_anchor: 0.031081
      },
      kip: {
        name: "unit.kip",
        to_anchor: 1e3
      }
    }
  };
  var measure32 = {
    METRIC: METRIC32,
    IMPERIAL: IMPERIAL7
  };
  var force_default = measure32;

  // ../backend/ui-ngx/src/app/shared/models/units/fuel-efficiency.ts
  var METRIC33 = {
    ratio: 2.35214583,
    units: {
      "km/L": {
        name: "unit.kilometers-per-liter",
        to_anchor: 1
      },
      "L/100km": {
        name: "unit.liters-per-100-km",
        to_anchor: 1,
        transform: (value) => 100 / value
      }
    }
  };
  var IMPERIAL8 = {
    ratio: 0.425144,
    units: {
      mpg: {
        name: "unit.miles-per-gallon",
        to_anchor: 0.425144
      },
      "gal/mi": {
        name: "unit.gallons-per-mile",
        to_anchor: 2.35214583
      }
    }
  };
  var measure33 = {
    METRIC: METRIC33,
    IMPERIAL: IMPERIAL8
  };
  var fuel_efficiency_default = measure33;

  // ../backend/ui-ngx/src/app/shared/models/units/frequency.ts
  var METRIC34 = {
    units: {
      mHz: {
        name: "unit.millihertz",
        tags: ["cycles per second"],
        to_anchor: 1 / 1e3
      },
      Hz: {
        name: "unit.hertz",
        tags: ["cycles per second"],
        to_anchor: 1
      },
      kHz: {
        name: "unit.kilohertz",
        tags: ["cycles per second"],
        to_anchor: 1e3
      },
      MHz: {
        name: "unit.megahertz",
        tags: ["cycles per second"],
        to_anchor: 1e3 * 1e3
      },
      GHz: {
        name: "unit.gigahertz",
        tags: ["cycles per second"],
        to_anchor: 1e3 * 1e3 * 1e3
      },
      THz: {
        name: "unit.terahertz",
        to_anchor: 1e3 * 1e3 * 1e3 * 1e3
      },
      rpm: {
        name: "unit.rotation-per-minute",
        tags: ["rotations per minute", "angular velocity"],
        to_anchor: 1 / 60
      },
      RPM: {
        name: "unit.rpm",
        tags: ["rotational speed", "angular velocity"],
        to_anchor: 1 / 60
      },
      "\u03BB": {
        name: "unit.lambda",
        tags: ["wavelength"],
        to_anchor: 299792458
      },
      bpm: {
        name: "unit.beats-per-minute",
        tags: ["heart rate", "pulse"],
        to_anchor: 0.0167
      },
      "deg/s": {
        name: "unit.deg-per-second",
        tags: ["angular velocity"],
        to_anchor: 1 / 360
      },
      "rad/s": {
        name: "unit.radian-per-second",
        tags: ["angular velocity"],
        to_anchor: 1 / (Math.PI * 2)
      }
    }
  };
  var measure34 = {
    METRIC: METRIC34
  };
  var frequency_default = measure34;

  // ../backend/ui-ngx/src/app/shared/models/units/heat-capacity.ts
  var METRIC35 = {
    units: {
      "J/K": {
        name: "unit.joule-per-kelvin",
        tags: ["heat capacity per unit temperature"],
        to_anchor: 1
      }
    }
  };
  var measure35 = {
    METRIC: METRIC35
  };
  var heat_capacity_default = measure35;

  // ../backend/ui-ngx/src/app/shared/models/units/illuminance.ts
  var METRIC36 = {
    ratio: 1 / 10.76391,
    units: {
      lx: {
        name: "unit.lux",
        tags: ["light level on a surface", "illuminance", "Lux", "lx"],
        to_anchor: 1
      },
      "cd/m\xB2": {
        name: "unit.candela-per-square-meter",
        tags: ["brightness", "light level", "Luminance"],
        to_anchor: 1
      },
      "lm/m\xB2": {
        name: "unit.lumen-per-square-meter",
        tags: ["light level"],
        to_anchor: 1
      }
    }
  };
  var IMPERIAL9 = {
    ratio: 10.76391,
    units: {
      fc: {
        name: "unit.foot-candle",
        tags: ["illuminance", "light level"],
        to_anchor: 1
      }
    }
  };
  var measure36 = {
    METRIC: METRIC36,
    IMPERIAL: IMPERIAL9
  };
  var illuminance_default = measure36;

  // ../backend/ui-ngx/src/app/shared/models/units/inductance.ts
  var METRIC37 = {
    units: {
      H: {
        name: "unit.henry",
        tags: ["inductance", "magnetic induction", "H"],
        to_anchor: 1
      },
      mH: {
        name: "unit.millihenry",
        tags: ["inductance", "millihenry", "mH"],
        to_anchor: 1e-3
      },
      \u00B5H: {
        name: "unit.microhenry",
        tags: ["inductance", "microhenry", "\xB5H"],
        to_anchor: 1e-6
      },
      nH: {
        name: "unit.nanohenry",
        tags: ["inductance", "nanohenry", "nH"],
        to_anchor: 1e-9
      },
      "T\xB7m/A": {
        name: "unit.tesla-meter-per-ampere",
        tags: ["magnetic field", "Tesla Meter per Ampere", "T\xB7m/A", "magnetic flux"],
        to_anchor: 1
      }
    }
  };
  var measure37 = {
    METRIC: METRIC37
  };
  var inductance_default = measure37;

  // ../backend/ui-ngx/src/app/shared/models/units/kinematic-viscosity.ts
  var METRIC38 = {
    ratio: 10.7639104167097,
    units: {
      "m\xB2/s": {
        name: "unit.square-meter-per-second",
        to_anchor: 1
      },
      "cm\xB2/s": {
        name: "unit.square-centimeter-per-second",
        to_anchor: 1e-4
      },
      St: {
        name: "unit.stoke",
        to_anchor: 1e-4
      },
      cSt: {
        name: "unit.centistokes",
        to_anchor: 1e-6
      }
    }
  };
  var IMPERIAL10 = {
    ratio: 0.09290304,
    units: {
      "ft\xB2/s": {
        name: "unit.square-foot-per-second",
        to_anchor: 0.09290304
      },
      "in\xB2/s": {
        name: "unit.square-inch-per-second",
        to_anchor: 64516e-8
      }
    }
  };
  var measure38 = {
    METRIC: METRIC38,
    IMPERIAL: IMPERIAL10
  };
  var kinematic_viscosity_default = measure38;

  // ../backend/ui-ngx/src/app/shared/models/units/length.ts
  var METRIC39 = {
    ratio: 3.28084,
    units: {
      nm: {
        name: "unit.nanometer",
        tags: ["level", "height", "distance", "width", "gap", "depth", "nanoscale", "atomic scale", "molecular scale"],
        to_anchor: 1e-9
      },
      \u03BCm: {
        name: "unit.micrometer",
        tags: ["level", "height", "distance", "width", "gap", "depth", "microns"],
        to_anchor: 1e-6
      },
      mm: {
        name: "unit.millimeter",
        tags: ["level", "height", "distance", "width", "gap", "depth", "rainfall", "precipitation", "displacement", "position", "movement", "transition"],
        to_anchor: 1e-3
      },
      cm: {
        name: "unit.centimeter",
        tags: ["level", "height", "distance", "width", "gap", "depth", "rainfall", "precipitation", "displacement", "position", "movement", "transition"],
        to_anchor: 0.01
      },
      dm: {
        name: "unit.decimeter",
        tags: ["level", "height", "distance", "width", "gap", "depth"],
        to_anchor: 0.1
      },
      m: {
        name: "unit.meter",
        tags: ["level", "height", "distance", "width", "gap", "depth"],
        to_anchor: 1
      },
      km: {
        name: "unit.kilometer",
        tags: ["distance", "height", "width", "gap", "depth"],
        to_anchor: 1e3
      },
      angstrom: {
        name: "unit.angstrom",
        tags: ["level", "height", "distance", "width", "gap", "depth", "atomic scale", "atomic distance", "nanoscale"],
        to_anchor: 1e-10
      }
    }
  };
  var IMPERIAL11 = {
    ratio: 1 / 3.28084,
    units: {
      in: {
        name: "unit.inch",
        tags: ["level", "height", "distance", "width", "gap", "depth"],
        to_anchor: 1 / 12
      },
      yd: {
        name: "unit.yard",
        tags: ["level", "height", "distance", "width", "gap", "depth"],
        to_anchor: 3
      },
      "ft-us": {
        name: "unit.foot-us",
        tags: ["us survey foot", "us survey feet", "ft-us", "surveying"],
        to_anchor: 1.000002
      },
      ft: {
        name: "unit.foot",
        tags: ["level", "height", "distance", "width", "gap", "depth", "feet"],
        to_anchor: 1
      },
      fathom: {
        name: "unit.fathom",
        tags: ["depth", "nautical measurement"],
        to_anchor: 6
      },
      mi: {
        name: "unit.mile",
        tags: ["level", "height", "distance", "width", "gap", "depth"],
        to_anchor: 5280
      },
      nmi: {
        name: "unit.nautical-mile",
        tags: ["level", "height", "distance", "width", "gap", "depth", "nautical mile"],
        to_anchor: 6076.12
      },
      pouce: {
        name: "unit.paris-inch",
        tags: ["level", "height", "distance", "width", "gap", "depth", "nautical mile"],
        to_anchor: 1.0657
      },
      thou: {
        name: "unit.thou",
        tags: ["measurement"],
        to_anchor: 1e-3 / 12
      },
      barleycorn: {
        name: "unit.barleycorn",
        tags: ["shoe size"],
        to_anchor: 1 / 36
      },
      hand: {
        name: "unit.hand",
        tags: ["horse measurement"],
        to_anchor: 4 / 12
      },
      ch: {
        name: "unit.chain",
        tags: ["land surveying"],
        to_anchor: 66
      },
      fur: {
        name: "unit.furlong",
        tags: ["land surveying"],
        to_anchor: 660
      },
      league: {
        name: "unit.league",
        tags: ["historical measurement"],
        to_anchor: 3 * 5280
      },
      link: {
        name: "unit.link",
        tags: ["land surveying"],
        to_anchor: 0.66
      },
      rod: {
        name: "unit.rod",
        tags: ["land surveying"],
        to_anchor: 16.5
      },
      cable: {
        name: "unit.cable",
        tags: ["distance", "nautical measurement"],
        to_anchor: 600
      },
      AU: {
        name: "unit.astronomical-unit",
        tags: ["distance", "celestial bodies", "solar system"],
        to_anchor: 149597870700 * 3.28084
      }
    }
  };
  var measure39 = {
    METRIC: METRIC39,
    IMPERIAL: IMPERIAL11
  };
  var length_default = measure39;

  // ../backend/ui-ngx/src/app/shared/models/units/light-exposure.ts
  var METRIC40 = {
    units: {
      "lx\xB7s": {
        name: "unit.lux-second",
        tags: ["illuminance over time"],
        to_anchor: 1
      }
    }
  };
  var measure40 = {
    METRIC: METRIC40
  };
  var light_exposure_default = measure40;

  // ../backend/ui-ngx/src/app/shared/models/units/liner-charge-density.ts
  var METRIC41 = {
    units: {
      "C/m": {
        name: "unit.coulomb-per-meter",
        tags: ["electric displacement field per length"],
        to_anchor: 1
      }
    }
  };
  var measure41 = {
    METRIC: METRIC41
  };
  var liner_charge_density_default = measure41;

  // ../backend/ui-ngx/src/app/shared/models/units/logarithmic-ratio.ts
  var METRIC42 = {
    units: {
      dB: {
        name: "unit.decibel",
        tags: ["noise level", "sound level", "volume", "acoustics"],
        to_anchor: 1
      },
      bel: {
        name: "unit.bel",
        tags: ["power ratio", "intensity ratio"],
        to_anchor: 10
      },
      Np: {
        name: "unit.neper",
        tags: ["gain", "loss", "attenuation"],
        to_anchor: 8.685889638
      }
    }
  };
  var measure42 = {
    METRIC: METRIC42
  };
  var logarithmic_ratio_default = measure42;

  // ../backend/ui-ngx/src/app/shared/models/units/luminous-efficacy.ts
  var METRIC43 = {
    units: {
      "lm/W": {
        name: "unit.lumens-per-watt",
        tags: ["lighting efficiency"],
        to_anchor: 1
      }
    }
  };
  var measure43 = {
    METRIC: METRIC43
  };
  var luminous_efficacy_default = measure43;

  // ../backend/ui-ngx/src/app/shared/models/units/luminous-flux.ts
  var METRIC44 = {
    units: {
      lm: {
        name: "unit.lumen",
        tags: ["total light output"],
        to_anchor: 1
      }
    }
  };
  var measure44 = {
    METRIC: METRIC44
  };
  var luminous_flux_default = measure44;

  // ../backend/ui-ngx/src/app/shared/models/units/luminous-intensity.ts
  var METRIC45 = {
    units: {
      cd: {
        name: "unit.candela",
        tags: ["light intensity"],
        to_anchor: 1
      }
    }
  };
  var measure45 = {
    METRIC: METRIC45
  };
  var luminous_intensity_default = measure45;

  // ../backend/ui-ngx/src/app/shared/models/units/magnetic-field-gradient.ts
  var METRIC46 = {
    units: {
      "T/m": {
        name: "unit.tesla-per-meter",
        to_anchor: 1
      },
      "G/cm": {
        name: "unit.gauss-per-centimeter",
        to_anchor: 0.01
      }
    }
  };
  var measure46 = {
    METRIC: METRIC46
  };
  var magnetic_field_gradient_default = measure46;

  // ../backend/ui-ngx/src/app/shared/models/units/magnetic-flux.ts
  var METRIC47 = {
    units: {
      Wb: {
        name: "unit.weber",
        to_anchor: 1
      },
      \u00B5Wb: {
        name: "unit.microweber",
        to_anchor: 1e-6
      },
      mWb: {
        name: "unit.milliweber",
        to_anchor: 1e-3
      },
      Mx: {
        name: "unit.maxwell",
        tags: ["magnetic field"],
        to_anchor: 1e-8
      },
      "G\xB7cm\xB2": {
        name: "unit.gauss-square-centimeter",
        to_anchor: 1e-8
      },
      "kG\xB7cm\xB2": {
        name: "unit.kilogauss-square-centimeter",
        to_anchor: 1e-5
      }
    }
  };
  var measure47 = {
    METRIC: METRIC47
  };
  var magnetic_flux_default = measure47;

  // ../backend/ui-ngx/src/app/shared/models/units/magnetic-flux-density.ts
  var METRIC48 = {
    units: {
      T: {
        name: "unit.tesla",
        tags: ["magnetic field strength"],
        to_anchor: 1
      },
      mT: {
        name: "unit.millitesla",
        tags: ["magnetic field strength"],
        to_anchor: 1e-3
      },
      \u03BCT: {
        name: "unit.microtesla",
        tags: ["magnetic field strength"],
        to_anchor: 1e-6
      },
      nT: {
        name: "unit.nanotesla",
        tags: ["magnetic field strength"],
        to_anchor: 1e-9
      },
      kT: {
        name: "unit.kilotesla",
        tags: ["magnetic field strength"],
        to_anchor: 1e3
      },
      MT: {
        name: "unit.megatesla",
        tags: ["magnetic field strength"],
        to_anchor: 1e6
      },
      G: {
        name: "unit.gauss",
        tags: ["magnetic field strength"],
        to_anchor: 1e-4
      },
      kG: {
        name: "unit.kilogauss",
        tags: ["magnetic field strength"],
        to_anchor: 0.1
      },
      \u03B3: {
        name: "unit.gamma",
        to_anchor: 1e-9
      },
      "A/m": {
        name: "unit.ampere-per-meter",
        tags: ["magnetic field strength", "magnetic field intensity"],
        to_anchor: 125663706143591e-20
      },
      Oe: {
        name: "unit.oersted",
        tags: ["magnetic field strength"],
        to_anchor: 1e-4
      }
    }
  };
  var measure48 = {
    METRIC: METRIC48
  };
  var magnetic_flux_density_default = measure48;

  // ../backend/ui-ngx/src/app/shared/models/units/magnetic-moment.ts
  var METRIC49 = {
    units: {
      "A\xB7m\xB2": {
        name: "unit.magnetic-dipole-moment",
        tags: ["magnetic dipole moment"],
        to_anchor: 1
      },
      \u03BCB: {
        name: "unit.bohr-magneton",
        tags: ["atomic physics"],
        to_anchor: 9274e-27
      }
    }
  };
  var measure49 = {
    METRIC: METRIC49
  };
  var magnetic_moment_default = measure49;

  // ../backend/ui-ngx/src/app/shared/models/units/magnetic-permeability.ts
  var METRIC50 = {
    units: {
      "H/m": {
        name: "unit.henry-per-meter",
        to_anchor: 1
      },
      "G/Oe": {
        name: "unit.gauss-per-oersted",
        tags: ["magnetic field"],
        to_anchor: 1 / 795774.715
      }
    }
  };
  var measure50 = {
    METRIC: METRIC50
  };
  var magnetic_permeability_default = measure50;

  // ../backend/ui-ngx/src/app/shared/models/units/mass.ts
  var METRIC51 = {
    ratio: 1 / 453.59237,
    units: {
      ng: {
        name: "unit.nanogram",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1e-9
      },
      mcg: {
        name: "unit.microgram",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1e-6
      },
      mg: {
        name: "unit.milligram",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1e-3
      },
      g: {
        name: "unit.gram",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1
      },
      kg: {
        name: "unit.kilogram",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1e3
      },
      t: {
        name: "unit.tonne",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1e6
      },
      Da: {
        name: "unit.dalton",
        tags: ["atomic mass unit", "AMU", "unified atomic mass unit"],
        to_anchor: 16605390666e-34
      },
      ct: {
        name: "unit.carat",
        tags: ["gemstone", "pearl", "jewelry", "carat", "ct"],
        to_anchor: 0.2
      }
    }
  };
  var IMPERIAL12 = {
    ratio: 453.59237,
    units: {
      oz: {
        name: "unit.ounce",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1 / 16
      },
      lb: {
        name: "unit.pound",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 1
      },
      st: {
        name: "unit.stone",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 14
      },
      "short tons": {
        name: "unit.short-tons",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 2e3
      },
      gr: {
        name: "unit.grain",
        tags: ["measurement"],
        to_anchor: 1 / 7e3
      },
      dr: {
        name: "unit.drachm",
        tags: ["measurement"],
        to_anchor: 1 / 256
      },
      qr: {
        name: "unit.quarter",
        tags: ["measurement"],
        to_anchor: 28
      },
      cwt: {
        name: "unit.hundredweight-count",
        tags: ["weight", "heaviness", "load"],
        to_anchor: 100
      },
      slug: {
        name: "unit.slug",
        tags: ["measurement"],
        to_anchor: 32.174
      }
    }
  };
  var measure51 = {
    METRIC: METRIC51,
    IMPERIAL: IMPERIAL12
  };
  var mass_default = measure51;

  // ../backend/ui-ngx/src/app/shared/models/units/mass-fraction.ts
  var METRIC52 = {
    units: {
      "\xB0Bx": {
        name: "unit.degrees-brix",
        tags: ["sugar content", "fruit ripeness"],
        to_anchor: 1
      }
    }
  };
  var measure52 = {
    METRIC: METRIC52
  };
  var mass_fraction_default = measure52;

  // ../backend/ui-ngx/src/app/shared/models/units/molar-concentration.ts
  var METRIC53 = {
    units: {
      "mol/m\xB3": {
        name: "unit.mole-per-cubic-meter",
        tags: ["amount of substance per unit volume"],
        to_anchor: 1
      }
    }
  };
  var measure53 = {
    METRIC: METRIC53
  };
  var molar_concentration_default = measure53;

  // ../backend/ui-ngx/src/app/shared/models/units/molar-energy.ts
  var METRIC54 = {
    units: {
      "J/mol": {
        name: "unit.joule-per-mole",
        to_anchor: 1
      }
    }
  };
  var measure54 = {
    METRIC: METRIC54
  };
  var molar_energy_default = measure54;

  // ../backend/ui-ngx/src/app/shared/models/units/molar-heat-capacity.ts
  var METRIC55 = {
    units: {
      "J/(mol\xB7K)": {
        name: "unit.joule-per-mole-kelvin",
        to_anchor: 1
      }
    }
  };
  var measure55 = {
    METRIC: METRIC55
  };
  var molar_heat_capacity_default = measure55;

  // ../backend/ui-ngx/src/app/shared/models/units/molar-mass.ts
  var METRIC56 = {
    units: {
      "g/mol": {
        name: "unit.gram-per-mole",
        to_anchor: 1
      },
      "kg/mol": {
        name: "unit.kilogram-per-mole",
        to_anchor: 1e3
      },
      "mg/mol": {
        name: "unit.milligram-per-mole",
        to_anchor: 1e-3
      }
    }
  };
  var measure56 = {
    METRIC: METRIC56
  };
  var molar_mass_default = measure56;

  // ../backend/ui-ngx/src/app/shared/models/units/number-concentration.ts
  var METRIC57 = {
    units: {
      "particles/mL": {
        name: "unit.particle-density",
        tags: ["particle concentration", "count"],
        to_anchor: 1
      }
    }
  };
  var measure57 = {
    METRIC: METRIC57
  };
  var number_concentration_default = measure57;

  // ../backend/ui-ngx/src/app/shared/models/units/parts-per-million.ts
  var METRIC58 = {
    units: {
      ppm: {
        name: "unit.ppm",
        tags: ["carbon dioxide", "co\xB2", "carbon monoxide", "co", "aqi", "air quality", "total volatile organic compounds", "tvoc"],
        to_anchor: 1
      },
      ppb: {
        name: "unit.ppb",
        tags: ["ozone", "o\xB3", "nitrogen dioxide", "no\xB2", "sulfur dioxide", "so\xB2", "aqi", "air quality", "tvoc"],
        to_anchor: 1e-3
      }
    }
  };
  var measure58 = {
    METRIC: METRIC58
  };
  var parts_per_million_default = measure58;

  // ../backend/ui-ngx/src/app/shared/models/units/power.ts
  var METRIC59 = {
    ratio: 0.737562149,
    units: {
      W: {
        name: "unit.watt",
        tags: ["horsepower", "performance", "electricity"],
        to_anchor: 1
      },
      \u03BCW: {
        name: "unit.microwatt",
        tags: ["horsepower", "performance", "electricity"],
        to_anchor: 1e-6
      },
      mW: {
        name: "unit.milliwatt",
        tags: ["horsepower", "performance", "electricity"],
        to_anchor: 1e-3
      },
      kW: {
        name: "unit.kilowatt",
        tags: ["horsepower", "performance", "electricity"],
        to_anchor: 1e3
      },
      MW: {
        name: "unit.megawatt",
        tags: ["horsepower", "performance", "electricity"],
        to_anchor: 1e6
      },
      GW: {
        name: "unit.gigawatt",
        tags: ["horsepower", "performance", "electricity"],
        to_anchor: 1e9
      },
      PS: {
        name: "unit.metric-horsepower",
        tags: ["performance"],
        to_anchor: 735.49875
      }
    }
  };
  var IMPERIAL13 = {
    ratio: 1 / 0.737562149,
    units: {
      "ft-lb/s": {
        name: "unit.foot-pound-per-second",
        tags: ["mechanical power"],
        to_anchor: 1
      },
      hp: {
        name: "unit.horsepower",
        tags: ["performance", "electricity"],
        to_anchor: 550
      },
      "BTU/s": {
        name: "unit.btu-per-second",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 778.16937
      },
      "BTU/h": {
        name: "unit.btu-per-hour",
        tags: ["heat transfer", "thermal energy", "HVAC"],
        to_anchor: 0.216158
      },
      "BTU/d": {
        name: "unit.btu-per-day",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 900613e-8
      },
      "MBtu/s": {
        name: "unit.btu-per-second",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 778169.37
      },
      "MBtu/h": {
        name: "unit.btu-per-hour",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 216.158
      },
      "MBtu/d": {
        name: "unit.btu-per-day",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 9.00613
      },
      "MMBtu/s": {
        name: "unit.btu-per-second",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 778169370
      },
      "MMBtu/h": {
        name: "unit.btu-per-hour",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 216158
      },
      "MMBtu/d": {
        name: "unit.btu-per-day",
        tags: ["heat transfer", "thermal energy"],
        to_anchor: 9006.13
      }
    }
  };
  var measure59 = {
    METRIC: METRIC59,
    IMPERIAL: IMPERIAL13
  };
  var power_default = measure59;

  // ../backend/ui-ngx/src/app/shared/models/units/power-density.ts
  var METRIC60 = {
    ratio: 64516e-8,
    units: {
      "mW/cm\xB2": {
        name: "unit.milliwatt-per-square-centimeter",
        tags: ["radiation intensity", "sunlight intensity", "signal power", "intensity", "UV Intensity"],
        to_anchor: 1e4
      },
      "W/cm\xB2": {
        name: "unit.watt-per-square-centimeter",
        tags: ["intensity of power"],
        to_anchor: 1e4
      },
      "kW/cm\xB2": {
        name: "unit.kilowatt-per-square-centimeter",
        tags: ["intensity of power"],
        to_anchor: 1e7
      },
      "mW/m\xB2": {
        name: "unit.milliwatt-per-square-meter",
        tags: ["intensity of power"],
        to_anchor: 1e-3
      },
      "W/m\xB2": {
        name: "unit.watt-per-square-meter",
        tags: ["intensity of power"],
        to_anchor: 1
      },
      "kW/m\xB2": {
        name: "unit.kilowatt-per-square-meter",
        tags: ["intensity of power"],
        to_anchor: 1e3
      }
    }
  };
  var IMPERIAL14 = {
    ratio: 1 / 64516e-8,
    units: {
      "W/in\xB2": {
        name: "unit.watt-per-square-inch",
        tags: ["intensity of power"],
        to_anchor: 1
      },
      "kW/in\xB2": {
        name: "unit.kilowatt-per-square-inch",
        tags: ["intensity of power"],
        to_anchor: 1e3
      }
    }
  };
  var measure60 = {
    METRIC: METRIC60,
    IMPERIAL: IMPERIAL14
  };
  var power_density_default = measure60;

  // ../backend/ui-ngx/src/app/shared/models/units/pressure.ts
  var METRIC61 = {
    ratio: 14503768078e-14,
    units: {
      Pa: {
        name: "unit.pascal",
        tags: ["force", "compression", "tension", "atmospheric pressure", "air pressure", "weather", "altitude", "flight"],
        to_anchor: 1e-3
      },
      kPa: {
        name: "unit.kilopascal",
        tags: ["force", "compression", "tension"],
        to_anchor: 1
      },
      MPa: {
        name: "unit.megapascal",
        tags: ["force", "compression", "tension"],
        to_anchor: 1e3
      },
      GPa: {
        name: "unit.gigapascal",
        tags: ["force", "compression", "tension"],
        to_anchor: 1e6
      },
      hPa: {
        name: "unit.hectopascal",
        tags: ["force", "compression", "tension", "atmospheric pressure"],
        to_anchor: 0.1
      },
      mbar: {
        name: "unit.millibar",
        tags: ["force", "compression", "tension"],
        to_anchor: 0.1
      },
      mb: {
        name: "unit.millibar",
        tags: ["atmospheric pressure", "air pressure", "weather", "altitude", "flight"],
        to_anchor: 0.1
      },
      bar: {
        name: "unit.bar",
        tags: ["force", "compression", "tension"],
        to_anchor: 100
      },
      kbar: {
        name: "unit.kilobar",
        tags: ["force", "compression", "tension"],
        to_anchor: 1e5
      },
      Torr: {
        name: "unit.torr",
        tags: ["force", "compression", "tension", "vacuum pressure"],
        to_anchor: 101325 / 76e4
      },
      mmHg: {
        name: "unit.millimeters-of-mercury",
        tags: ["force", "compression", "tension", "vacuum pressure"],
        to_anchor: 0.133322
      },
      atm: {
        name: "unit.atmospheres",
        tags: ["force", "compression", "tension", "atmospheric pressure"],
        to_anchor: 101.325
      },
      "Pa/m\xB2": {
        name: "unit.pascal-per-square-meter",
        tags: ["stress", "mechanical strength"],
        to_anchor: 1e-3
      },
      "N/mm\xB2": {
        name: "unit.newton-per-square-millimeter",
        tags: ["stress", "mechanical strength"],
        to_anchor: 1e3
      },
      "N/m\xB2": {
        name: "unit.newton-per-square-meter",
        tags: ["stress", "mechanical strength"],
        to_anchor: 1e-3
      },
      "kN/m\xB2": {
        name: "unit.kilonewton-per-square-meter",
        tags: ["stress", "mechanical strength"],
        to_anchor: 1
      },
      "kgf/m\xB2": {
        name: "unit.kilogram-force-per-square-meter",
        tags: ["stress", "mechanical strength"],
        to_anchor: 980665e-8
      },
      "Pa/cm\xB2": {
        name: "unit.pascal-per-square-centimeter",
        tags: ["stress", "mechanical strength"],
        to_anchor: 0.1
      }
    }
  };
  var IMPERIAL15 = {
    ratio: 1 / 14503768078e-14,
    units: {
      psi: {
        name: "unit.pounds-per-square-inch",
        tags: ["force", "compression", "tension"],
        to_anchor: 1e-3
      },
      ksi: {
        name: "unit.kilopound-per-square-inch",
        tags: ["force", "compression", "tension"],
        to_anchor: 1
      },
      inHg: {
        name: "unit.inch-of-mercury",
        tags: ["force", "compression", "tension", "vacuum pressure", "atmospheric pressure", "barometric pressure"],
        to_anchor: 491154e-9
      },
      "psi/in\xB2": {
        name: "unit.pound-per-square-inch",
        tags: ["stress", "mechanical strength"],
        to_anchor: 1e-3
      },
      "tonf/in\xB2": {
        name: "unit.ton-force-per-square-inch",
        tags: ["stress", "mechanical strength"],
        to_anchor: 2
      }
    }
  };
  var measure61 = {
    METRIC: METRIC61,
    IMPERIAL: IMPERIAL15
  };
  var pressure_default = measure61;

  // ../backend/ui-ngx/src/app/shared/models/units/radiance.ts
  var METRIC62 = {
    units: {
      "W/(m\xB2\xB7sr)": {
        name: "unit.watt-per-square-metre-steradian",
        tags: ["radiant flux density"],
        to_anchor: 1
      }
    }
  };
  var measure62 = {
    METRIC: METRIC62
  };
  var radiance_default = measure62;

  // ../backend/ui-ngx/src/app/shared/models/units/radiant-intensity.ts
  var METRIC63 = {
    units: {
      "W/sr": {
        name: "unit.watt-per-steradian",
        tags: ["power per unit solid angle"],
        to_anchor: 1
      }
    }
  };
  var measure63 = {
    METRIC: METRIC63
  };
  var radiant_intensity_default = measure63;

  // ../backend/ui-ngx/src/app/shared/models/units/radiation-dose.ts
  var METRIC64 = {
    units: {
      Sv: {
        name: "unit.sievert",
        tags: ["sievert", "radiation dose equivalent", "Sv"],
        to_anchor: 1
      },
      Gy: {
        name: "unit.gray",
        tags: ["absorbed dose", "gray", "Gy"],
        to_anchor: 1
      },
      Rad: {
        name: "unit.rad",
        tags: ["rad"],
        to_anchor: 0.01
      },
      Rem: {
        name: "unit.rem",
        tags: ["radiation dose equivalent"],
        to_anchor: 0.01
      },
      R: {
        name: "unit.roentgen",
        tags: ["radiation exposure"],
        to_anchor: 93e-4
      },
      "C/kg": {
        name: "unit.coulombs-per-kilogram",
        tags: ["radiation exposure", "electric charge-to-mass ratio"],
        to_anchor: 34
      },
      cps: {
        name: "unit.cps",
        tags: ["radiation detection"],
        to_anchor: 1
      }
    }
  };
  var measure64 = {
    METRIC: METRIC64
  };
  var radiation_dose_default = measure64;

  // ../backend/ui-ngx/src/app/shared/models/units/radioactive-decay.ts
  var METRIC65 = {
    units: {
      "Bq/s": {
        name: "unit.becquerels-per-second",
        to_anchor: 1
      },
      "Ci/s": {
        name: "unit.curies-per-second",
        to_anchor: 37e9
      }
    }
  };
  var measure65 = {
    METRIC: METRIC65
  };
  var radioactive_decay_default = measure65;

  // ../backend/ui-ngx/src/app/shared/models/units/radioactivity.ts
  var METRIC66 = {
    units: {
      Bq: {
        name: "unit.becquerel",
        tags: ["radioactivity", "decay rate"],
        to_anchor: 1
      },
      Ci: {
        name: "unit.curie",
        tags: ["radiation"],
        to_anchor: 37e9
      },
      Rd: {
        name: "unit.rutherford",
        tags: ["radioactive decay"],
        to_anchor: 37e3
      },
      dps: {
        name: "unit.dps",
        tags: ["radioactive decay"],
        to_anchor: 1
      }
    }
  };
  var measure66 = {
    METRIC: METRIC66
  };
  var radioactivity_default = measure66;

  // ../backend/ui-ngx/src/app/shared/models/units/radioactivity-concentration.ts
  var METRIC67 = {
    units: {
      "Bq/m\xB3": {
        name: "unit.becquerels-per-cubic-meter",
        tags: ["radiation"],
        to_anchor: 1
      },
      "Ci/L": {
        name: "unit.curies-per-liter",
        tags: ["radiation"],
        to_anchor: 37e9 * 1e3
      }
    }
  };
  var measure67 = {
    METRIC: METRIC67
  };
  var radioactivity_concentration_default = measure67;

  // ../backend/ui-ngx/src/app/shared/models/units/reciprocal-length.ts
  var METRIC68 = {
    units: {
      "m\u207B\xB9": {
        name: "unit.reciprocal-metre",
        tags: ["wavenumber", "wave density", "wave frequency"],
        to_anchor: 1
      }
    }
  };
  var measure68 = {
    METRIC: METRIC68
  };
  var reciprocal_length_default = measure68;

  // ../backend/ui-ngx/src/app/shared/models/units/resistance.ts
  var METRIC69 = {
    units: {
      \u03A9: {
        name: "unit.ohm",
        tags: ["electrical resistance", "impedance"],
        to_anchor: 1
      },
      \u03BC\u03A9: {
        name: "unit.microohm",
        tags: ["electrical resistance"],
        to_anchor: 1e-6
      },
      m\u03A9: {
        name: "unit.milliohm",
        tags: ["electrical resistance"],
        to_anchor: 1e-3
      },
      k\u03A9: {
        name: "unit.kilohm",
        tags: ["electrical resistance"],
        to_anchor: 1e3
      },
      M\u03A9: {
        name: "unit.megohm",
        tags: ["electrical resistance"],
        to_anchor: 1e6
      },
      G\u03A9: {
        name: "unit.gigohm",
        tags: ["electrical resistance"],
        to_anchor: 1e9
      }
    }
  };
  var measure69 = {
    METRIC: METRIC69
  };
  var resistance_default = measure69;

  // ../backend/ui-ngx/src/app/shared/models/units/reynolds-number.ts
  var METRIC70 = {
    units: {
      Re: {
        name: "unit.reynolds",
        tags: ["fluid flow regime", "fluid mechanics"],
        to_anchor: 1
      }
    }
  };
  var measure70 = {
    METRIC: METRIC70
  };
  var reynolds_number_default = measure70;

  // ../backend/ui-ngx/src/app/shared/models/units/signal-level.ts
  var METRIC71 = {
    units: {
      dBmV: {
        name: "unit.dbmV",
        tags: ["decibels millivolt", "voltage level"],
        to_anchor: 1
      },
      dBm: {
        name: "unit.dbm",
        tags: ["decibel milliwatts", "output power"],
        to_anchor: 1
      },
      rssi: {
        name: "unit.rssi",
        tags: ["signal strength", "received signal strength indicator"],
        to_anchor: 1
      }
    }
  };
  var measure71 = {
    METRIC: METRIC71
  };
  var signal_level_default = measure71;

  // ../backend/ui-ngx/src/app/shared/models/units/solid-angle.ts
  var METRIC72 = {
    units: {
      sr: {
        name: "unit.steradian",
        tags: ["spatial extent"],
        to_anchor: 1
      }
    }
  };
  var measure72 = {
    METRIC: METRIC72
  };
  var solid_angle_default = measure72;

  // ../backend/ui-ngx/src/app/shared/models/units/specific-energy.ts
  var METRIC73 = {
    units: {
      "J/kg": {
        name: "unit.joule-per-kilogram",
        to_anchor: 1
      }
    }
  };
  var measure73 = {
    METRIC: METRIC73
  };
  var specific_energy_default = measure73;

  // ../backend/ui-ngx/src/app/shared/models/units/specific-heat-capacity.ts
  var METRIC74 = {
    units: {
      "J/(kg\xB7K)": {
        name: "unit.joule-per-kilogram-kelvin",
        tags: ["heat capacity per unit mass and temperature"],
        to_anchor: 1
      }
    }
  };
  var measure74 = {
    METRIC: METRIC74
  };
  var specific_heat_capacity_default = measure74;

  // ../backend/ui-ngx/src/app/shared/models/units/specific-humidity.ts
  var METRIC75 = {
    units: {
      "g/kg": {
        name: "unit.gram-per-kilogram",
        tags: ["humidity", "moisture"],
        to_anchor: 1
      }
    }
  };
  var measure75 = {
    METRIC: METRIC75
  };
  var specific_humidity_default = measure75;

  // ../backend/ui-ngx/src/app/shared/models/units/specific-volume.ts
  var METRIC76 = {
    units: {
      "m\xB3/kg": {
        name: "unit.cubic-meter-per-kilogram",
        tags: ["volume per unit mass"],
        to_anchor: 1
      }
    }
  };
  var measure76 = {
    METRIC: METRIC76
  };
  var specific_volume_default = measure76;

  // ../backend/ui-ngx/src/app/shared/models/units/speed.ts
  var METRIC77 = {
    ratio: 1 / 1.609344,
    units: {
      "m/s": {
        name: "unit.meter-per-second",
        tags: ["velocity", "pace", "peak", "peak to peak", "root mean square (RMS)", "vibration", "wind speed", "weather"],
        to_anchor: 3.6
      },
      "km/h": {
        name: "unit.kilometer-per-hour",
        tags: ["velocity", "pace"],
        to_anchor: 1
      },
      "mm/min": {
        name: "unit.millimeters-per-minute",
        tags: ["feed rate", "cutting feed rate"],
        to_anchor: 6e-5
      },
      "m/min": {
        name: "unit.meter-per-minute",
        tags: ["velocity", "pace"],
        to_anchor: 0.06
      },
      "mm/s": {
        name: "unit.millimeters-per-second",
        tags: ["velocity", "vibration rate"],
        to_anchor: 36e-4
      }
    }
  };
  var IMPERIAL16 = {
    ratio: 1.609344,
    units: {
      mph: {
        name: "unit.mile-per-hour",
        tags: ["velocity", "pace"],
        to_anchor: 1
      },
      kt: {
        name: "unit.knot",
        tags: ["velocity", "pace"],
        to_anchor: 1.150779
      },
      "ft/s": {
        name: "unit.foot-per-second",
        tags: ["velocity", "pace"],
        to_anchor: 0.681818
      },
      "ft/min": {
        name: "unit.foot-per-minute",
        tags: ["velocity", "pace"],
        to_anchor: 0.0113636
      },
      "in/s": {
        name: "unit.inch-per-second",
        tags: ["velocity", "pace"],
        to_anchor: 0.0568182
      },
      "in/h": {
        name: "unit.inch-per-hour",
        tags: ["velocity", "pace"],
        to_anchor: 1578e-8
      }
    }
  };
  var measure77 = {
    METRIC: METRIC77,
    IMPERIAL: IMPERIAL16
  };
  var speed_default = measure77;

  // ../backend/ui-ngx/src/app/shared/models/units/surface-charge-density.ts
  var METRIC78 = {
    units: {
      "C/m\xB2": {
        name: "unit.coulomb-per-square-meter",
        tags: ["electric surface charge density"],
        to_anchor: 1
      }
    }
  };
  var measure78 = {
    METRIC: METRIC78
  };
  var surface_charge_density_default = measure78;

  // ../backend/ui-ngx/src/app/shared/models/units/surface-tension.ts
  var METRIC79 = {
    units: {
      "N/m": {
        name: "unit.newton-per-meter",
        tags: ["linear density", "force per unit length"],
        to_anchor: 1
      }
    }
  };
  var measure79 = {
    METRIC: METRIC79
  };
  var surface_tension_default = measure79;

  // ../backend/ui-ngx/src/app/shared/models/units/temperature.ts
  var METRIC80 = {
    transform: (C) => C / (5 / 9) + 32,
    units: {
      "\xB0C": {
        name: "unit.celsius",
        tags: ["heat", "cold", "warmth", "degrees", "shipment condition"],
        to_anchor: 1
      },
      K: {
        name: "unit.kelvin",
        tags: ["heat", "cold", "warmth", "degrees", "color quality", "white balance", "color temperature"],
        to_anchor: 1,
        anchor_shift: 273.15
      }
    }
  };
  var IMPERIAL17 = {
    transform: (F) => (F - 32) * (5 / 9),
    units: {
      "\xB0F": {
        name: "unit.fahrenheit",
        tags: ["heat", "cold", "warmth", "degrees"],
        to_anchor: 1
      },
      "\xB0R": {
        name: "unit.rankine",
        tags: ["heat", "cold", "warmth"],
        to_anchor: 1,
        anchor_shift: 459.67
      }
    }
  };
  var measure80 = {
    METRIC: METRIC80,
    IMPERIAL: IMPERIAL17
  };
  var temperature_default = measure80;

  // ../backend/ui-ngx/src/app/shared/models/units/thermal-conductivity.ts
  var METRIC81 = {
    units: {
      "W/(m\xB7K)": {
        name: "unit.watt-per-meter-kelvin",
        to_anchor: 1
      }
    }
  };
  var measure81 = {
    METRIC: METRIC81
  };
  var thermal_conductivity_default = measure81;

  // ../backend/ui-ngx/src/app/shared/models/units/time.ts
  var daysInYear = 365.25;
  var METRIC82 = {
    units: {
      ns: {
        name: "unit.nanosecond",
        tags: ["duration", "interval"],
        to_anchor: 1 / 1e9
      },
      \u03BCs: {
        name: "unit.microsecond",
        tags: ["duration", "interval"],
        to_anchor: 1 / 1e6
      },
      ms: {
        name: "unit.millisecond",
        tags: ["duration", "interval"],
        to_anchor: 1 / 1e3
      },
      s: {
        name: "unit.second",
        tags: ["duration", "interval"],
        to_anchor: 1
      },
      min: {
        name: "unit.minute",
        tags: ["duration", "interval"],
        to_anchor: 60
      },
      h: {
        name: "unit.hour",
        tags: ["duration", "interval"],
        to_anchor: 60 * 60
      },
      d: {
        name: "unit.day",
        tags: ["duration", "interval"],
        to_anchor: 60 * 60 * 24
      },
      wk: {
        name: "unit.week",
        tags: ["duration", "interval"],
        to_anchor: 60 * 60 * 24 * 7
      },
      mo: {
        name: "unit.month",
        tags: ["duration", "interval"],
        to_anchor: 60 * 60 * 24 * daysInYear / 12
      },
      yr: {
        name: "unit.year",
        tags: ["duration", "interval"],
        to_anchor: 60 * 60 * 24 * daysInYear
      }
    }
  };
  var measure82 = {
    METRIC: METRIC82
  };
  var time_default = measure82;

  // ../backend/ui-ngx/src/app/shared/models/units/torque.ts
  var METRIC83 = {
    ratio: 1 / 1.355818,
    units: {
      Nm: {
        name: "unit.newton-meter",
        tags: ["rotational force", "newton meter", "Nm"],
        to_anchor: 1
      }
    }
  };
  var IMPERIAL18 = {
    ratio: 1.355818,
    units: {
      "lbf-ft": {
        name: "unit.foot-pounds",
        tags: ["rotational force"],
        to_anchor: 1
      },
      "in\xB7lbf": {
        name: "unit.inch-pounds",
        tags: ["rotational force"],
        to_anchor: 1 / 12
      }
    }
  };
  var measure83 = {
    METRIC: METRIC83,
    IMPERIAL: IMPERIAL18
  };
  var torque_default = measure83;

  // ../backend/ui-ngx/src/app/shared/models/units/turbidity.ts
  var METRIC84 = {
    units: {
      NTU: {
        name: "unit.turbidity",
        tags: ["water turbidity", "water clarity", "Nephelometric Turbidity Units"],
        to_anchor: 1
      }
    }
  };
  var measure84 = {
    METRIC: METRIC84
  };
  var turbidity_default = measure84;

  // ../backend/ui-ngx/src/app/shared/models/units/voltage.ts
  var METRIC85 = {
    units: {
      pV: {
        name: "unit.picovolt",
        tags: ["volts"],
        to_anchor: 1e-12
      },
      nV: {
        name: "unit.nanovolt",
        tags: ["volts"],
        to_anchor: 1e-9
      },
      \u03BCV: {
        name: "unit.microvolt",
        tags: ["electric potential", "electric tension"],
        to_anchor: 1e-6
      },
      mV: {
        name: "unit.millivolt",
        tags: ["electric potential", "electric tension"],
        to_anchor: 1e-3
      },
      V: {
        name: "unit.volt",
        tags: ["electric potential", "electric tension", "power source", "battery", "battery level"],
        to_anchor: 1
      },
      kV: {
        name: "unit.kilovolt",
        tags: ["electric potential", "electric tension"],
        to_anchor: 1e3
      },
      MV: {
        name: "unit.megavolt",
        tags: ["electric potential", "electric tension"],
        to_anchor: 1e6
      }
    }
  };
  var measure85 = {
    METRIC: METRIC85
  };
  var voltage_default = measure85;

  // ../backend/ui-ngx/src/app/shared/models/units/volume.ts
  var METRIC86 = {
    ratio: 33.8140226,
    units: {
      "mm\xB3": {
        name: "unit.cubic-millimeter",
        tags: ["capacity", "extent"],
        to_anchor: 1 / 1e6
      },
      "cm\xB3": {
        name: "unit.cubic-centimeter",
        tags: ["capacity", "extent"],
        to_anchor: 1 / 1e3
      },
      \u00B5L: {
        name: "unit.microliter",
        tags: ["liquid measurement"],
        to_anchor: 1e-6
      },
      mL: {
        name: "unit.milliliter",
        tags: ["capacity", "extent"],
        to_anchor: 1 / 1e3
      },
      L: {
        name: "unit.liter",
        tags: ["capacity", "extent"],
        to_anchor: 1
      },
      hL: {
        name: "unit.hectoliter",
        tags: ["capacity", "extent"],
        to_anchor: 100
      },
      "m\xB3": {
        name: "unit.cubic-meter",
        tags: ["capacity", "extent"],
        to_anchor: 1e3
      },
      "km\xB3": {
        name: "unit.cubic-kilometer",
        tags: ["capacity", "extent"],
        to_anchor: 1e12
      }
    }
  };
  var IMPERIAL19 = {
    ratio: 1 / 33.8140226,
    units: {
      tsp: {
        name: "unit.teaspoon",
        tags: ["cooking measurement"],
        to_anchor: 1 / 6
      },
      tbsp: {
        name: "unit.tablespoon",
        tags: ["cooking measurement"],
        to_anchor: 1 / 2
      },
      "in\xB3": {
        name: "unit.cubic-inch",
        tags: ["capacity", "extent"],
        to_anchor: 0.55411
      },
      "fl-oz": {
        name: "unit.fluid-ounce",
        tags: ["capacity", "extent"],
        to_anchor: 1
      },
      cup: {
        name: "unit.cup",
        tags: ["cooking measurement"],
        to_anchor: 8
      },
      pt: {
        name: "unit.pint",
        tags: ["capacity", "extent"],
        to_anchor: 16
      },
      qt: {
        name: "unit.quart",
        tags: ["capacity", "extent"],
        to_anchor: 32
      },
      gal: {
        name: "unit.gallon",
        tags: ["capacity", "extent"],
        to_anchor: 128
      },
      "ft\xB3": {
        name: "unit.cubic-foot",
        tags: ["capacity", "extent"],
        to_anchor: 957.506
      },
      "yd\xB3": {
        name: "unit.cubic-yard",
        tags: ["capacity", "extent"],
        to_anchor: 25852.7
      },
      bbl: {
        name: "unit.oil-barrels",
        tags: ["capacity", "extent"],
        to_anchor: 5376
      },
      gi: {
        name: "unit.gill",
        tags: ["liquid measurement"],
        to_anchor: 4
      },
      hhd: {
        name: "unit.hogshead",
        tags: ["liquid measurement"],
        to_anchor: 8064
      }
    }
  };
  var measure86 = {
    METRIC: METRIC86,
    IMPERIAL: IMPERIAL19
  };
  var volume_default = measure86;

  // ../backend/ui-ngx/src/app/shared/models/units/volume-flow.ts
  var METRIC87 = {
    ratio: 33.8140227,
    units: {
      "L/s": {
        name: "unit.liter-per-second",
        tags: ["airflow", "ventilation", "HVAC", "gas flow rate"],
        to_anchor: 1
      },
      "dm\xB3/s": {
        name: "unit.cubic-decimeter-per-second",
        tags: ["cubic decimeter per second"],
        to_anchor: 1
      },
      "mL/min": {
        name: "unit.milliliters-per-minute",
        tags: ["flow rate", "fluid dynamics"],
        to_anchor: 1 / 6e4
      },
      "L/min": {
        name: "unit.liter-per-minute",
        tags: ["airflow", "ventilation", "HVAC", "gas flow rate"],
        to_anchor: 1 / 60
      },
      "L/hr": {
        name: "unit.liters-per-hour",
        tags: ["fuel consumption"],
        to_anchor: 1 / 3600
      },
      "m\xB3/s": {
        name: "unit.cubic-meters-per-second",
        tags: ["airflow", "ventilation", "HVAC", "gas flow rate"],
        to_anchor: 1e3
      },
      "m\xB3/hr": {
        name: "unit.cubic-meters-per-hour",
        tags: ["airflow", "ventilation", "HVAC", "gas flow rate"],
        to_anchor: 5 / 18
      }
    }
  };
  var IMPERIAL20 = {
    ratio: 1 / 33.8140227,
    units: {
      "fl-oz/s": {
        name: "unit.fluid-ounce-per-second",
        tags: ["fluid ounce per second", "fl-oz/s"],
        to_anchor: 1
      },
      "ft\xB3/s": {
        name: "unit.cubic-foot-per-second",
        tags: ["flow rate", "fluid flow"],
        to_anchor: 957.506
      },
      "ft\xB3/min": {
        name: "unit.cubic-foot-per-minute",
        tags: ["airflow", "ventilation", "HVAC", "gas flow rate", "CFM", "flow rate", "fluid flow"],
        to_anchor: 957.506 / 60
      },
      "gal/hr": {
        name: "unit.gallons-per-hour",
        tags: ["fuel consumption"],
        to_anchor: 128 / 3600
      },
      "GPM": {
        name: "unit.gallons-per-minute",
        tags: ["airflow", "ventilation", "HVAC", "gas flow rate"],
        to_anchor: 128 / 60
      }
    }
  };
  var measure87 = {
    METRIC: METRIC87,
    IMPERIAL: IMPERIAL20
  };
  var volume_flow_default = measure87;

  // shim:utils
  var deepClone = (x) => Array.isArray(x) ? x.map(deepClone) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k,v]) => [k,deepClone(v)])) : x;

  // ../backend/ui-ngx/src/app/shared/models/unit.models.ts
  var allMeasures = Object.freeze({
    temperature: temperature_default,
    pressure: pressure_default,
    voltage: voltage_default,
    "current-density": current_density_default,
    "electric-current": electric_current_default,
    power: power_default,
    energy: energy_default,
    speed: speed_default,
    length: length_default,
    mass: mass_default,
    time: time_default,
    area: area_default,
    volume: volume_default,
    "volume-flow": volume_flow_default,
    density: density_default,
    acceleration: acceleration_default,
    "air-quality-index": air_quality_index_default,
    illuminance: illuminance_default,
    "signal-level": signal_level_default,
    "fuel-efficiency": fuel_efficiency_default,
    frequency: frequency_default,
    capacitance: capacitance_default,
    inductance: inductance_default,
    resistance: resistance_default,
    torque: torque_default,
    force: force_default,
    "magnetic-flux-density": magnetic_flux_density_default,
    "magnetic-flux": magnetic_flux_default,
    radioactivity: radioactivity_default,
    "radioactive-decay": radioactive_decay_default,
    "specific-energy": specific_energy_default,
    "specific-heat-capacity": specific_heat_capacity_default,
    "kinematic-viscosity": kinematic_viscosity_default,
    "dynamic-viscosity": dynamic_viscosity_default,
    "thermal-conductivity": thermal_conductivity_default,
    turbidity: turbidity_default,
    "earthquake-magnitude": earthquake_magnitude_default,
    "data-transfer-rate": data_transfer_rate_default,
    "parts-per-million": parts_per_million_default,
    "molar-concentration": molar_concentration_default,
    "number-concentration": number_concentration_default,
    "catalytic-activity": catalytic_activity_default,
    "catalytic-concentration": catalytic_concentration_default,
    charge: charge_default,
    "electric-charge-density": electric_charge_density_default,
    "electric-dipole-moment": electric_dipole_moment_default,
    "electric-field-strength": electric_field_strength_default,
    "electric-flux": electric_flux_default,
    "electric-permittivity": electric_permittivity_default,
    "electric-polarizability": electric_polarizability_default,
    "electrical-conductance": electrical_conductance_default,
    "electrical-conductivity": electrical_conductivity_default,
    "magnetic-field-gradient": magnetic_field_gradient_default,
    "magnetic-moment": magnetic_moment_default,
    "magnetic-permeability": magnetic_permeability_default,
    radiance: radiance_default,
    "radiant-intensity": radiant_intensity_default,
    "radiation-dose": radiation_dose_default,
    "radioactivity-concentration": radioactivity_concentration_default,
    "reciprocal-length": reciprocal_length_default,
    "reynolds-number": reynolds_number_default,
    "surface-charge-density": surface_charge_density_default,
    "surface-tension": surface_tension_default,
    "specific-volume": specific_volume_default,
    "specific-humidity": specific_humidity_default,
    "angular-acceleration": angular_acceleration_default,
    angle: angle_default,
    "solid-angle": solid_angle_default,
    "light-exposure": light_exposure_default,
    "luminous-intensity": luminous_intensity_default,
    "luminous-flux": luminous_flux_default,
    "luminous-efficacy": luminous_efficacy_default,
    "molar-energy": molar_energy_default,
    "molar-heat-capacity": molar_heat_capacity_default,
    "molar-mass": molar_mass_default,
    "mass-fraction": mass_fraction_default,
    "logarithmic-ratio": logarithmic_ratio_default,
    "dimension-ratio": dimension_ratio_default,
    "absorbed-dose-rate": absorbed_dose_rate_default,
    acidity: acidity_default,
    "amount-of-substance": amount_of_substance_default,
    digital: digital_default,
    "area-density": area_density_default,
    "energy-density": energy_density_default,
    "heat-capacity": heat_capacity_default,
    "linear-charge-density": liner_charge_density_default,
    "power-density": power_density_default
  });
  var UnitSystem = /* @__PURE__ */ ((UnitSystem2) => {
    UnitSystem2["METRIC"] = "METRIC";
    UnitSystem2["IMPERIAL"] = "IMPERIAL";
    UnitSystem2["HYBRID"] = "HYBRID";
    return UnitSystem2;
  })(UnitSystem || {});
  var UnitSystems = Object.values(UnitSystem);
  var Converter = class {
    measureData;
    unitCache;
    constructor(measures, unitCache) {
      this.measureData = measures;
      this.unitCache = unitCache;
    }
    getUnitConverter(from, to) {
      return (value) => this.convert(value, from, to);
    }
    convert(value, from, to) {
      const origin = this.getUnit(from);
      const destination = this.getUnit(to);
      if (!origin) {
        throw new Error(`Unsupported unit: ${from}`);
      }
      if (!destination) {
        throw new Error(`Unsupported unit: ${to}`);
      }
      if (origin.abbr === destination.abbr) {
        return value;
      }
      if (destination.measure !== origin.measure) {
        throw Error(`Cannot convert incompatible measures: ${origin.measure} to ${destination.measure}`);
      }
      let result = value * origin.unit.to_anchor;
      if (origin.unit.anchor_shift) {
        result -= origin.unit.anchor_shift;
      }
      if (typeof origin.unit.transform === "function") {
        result = origin.unit.transform(result);
      }
      if (origin.system !== destination.system) {
        const measureUnits = this.measureData[origin.measure][origin.system];
        const transform = measureUnits?.transform;
        const ratio = measureUnits?.ratio;
        if (typeof transform === "function") {
          result = transform(result);
        } else if (typeof ratio === "number") {
          result *= ratio;
        } else {
          throw Error("System anchor requires a defined ratio or transform function");
        }
      }
      if (destination.unit.anchor_shift) {
        result += destination.unit.anchor_shift;
      }
      if (typeof destination.unit.transform === "function") {
        result = destination.unit.transform(result);
      }
      return result / destination.unit.to_anchor;
    }
    getDefaultUnit(measureName, unitSystem) {
      if (!this.isMeasure(measureName)) {
        return null;
      }
      const units = this.getUnitsForMeasure(measureName, unitSystem);
      if (!units) {
        return null;
      }
      for (const [abbr, unit] of Object.entries(units)) {
        if (unit.to_anchor === 1 && (!unit.anchor_shift || unit.anchor_shift === 0)) {
          return abbr;
        }
      }
      return null;
    }
    getUnit(abbr) {
      return this.unitCache.get(abbr) ?? null;
    }
    describe(abbr) {
      const unit = this.getUnit(abbr);
      return unit ? this.describeUnit(unit) : null;
    }
    listUnits(measureName, unitSystem) {
      const results = [];
      const measures = measureName ? { [measureName]: this.measureData[measureName] } : this.measureData;
      for (const [name, measure88] of Object.entries(measures)) {
        if (!this.isMeasure(name)) {
          continue;
        }
        const systems = unitSystem ? [unitSystem] : Object.keys(measure88);
        for (const system of systems) {
          const units = this.getUnitsForMeasure(name, system);
          if (!units) {
            continue;
          }
          for (const abbr of Object.keys(units)) {
            results.push(this.describe(abbr));
          }
        }
      }
      return results;
    }
    unitsGroupByMeasure(measureName, unitSystem, tagFilter) {
      const results = {};
      const measures = measureName ? { [measureName]: this.measureData[measureName] } : this.measureData;
      for (const [name, measure88] of Object.entries(measures)) {
        if (!this.isMeasure(name)) {
          continue;
        }
        results[name] = [];
        const systems = unitSystem ? [unitSystem] : Object.keys(measure88);
        for (const system of systems) {
          const units = this.getUnitsForMeasure(name, system);
          if (!units) {
            continue;
          }
          for (const abbr of Object.keys(units)) {
            const unitInfo = this.describe(abbr);
            if (!tagFilter || unitInfo.tags.includes(tagFilter)) {
              results[name].push(unitInfo);
            }
          }
        }
        if (!results[name].length) {
          delete results[name];
        }
      }
      return results;
    }
    describeUnit(unit) {
      return {
        abbr: unit.abbr,
        measure: unit.measure,
        system: unit.system,
        name: unit.unit.name,
        tags: unit.unit.tags
      };
    }
    isMeasure(measureName) {
      return measureName in this.measureData;
    }
    getUnitsForMeasure(measureName, unitSystem) {
      const measure88 = this.measureData[measureName];
      let system = unitSystem;
      let units = measure88[system]?.units;
      if (!units && unitSystem === "IMPERIAL" /* IMPERIAL */) {
        system = "METRIC" /* METRIC */;
        units = measure88[system]?.units;
      }
      return units ?? null;
    }
  };
  function buildUnitCache(measures, translate) {
    const unitCache = /* @__PURE__ */ new Map();
    for (const [measureName, measure88] of Object.entries(measures)) {
      for (const [systemName, system] of Object.entries(
        measure88
      )) {
        for (const [testAbbr, unit] of Object.entries(system.units)) {
          unit.name = translate.instant(unit.name);
          const measureNameTranslation = translate.instant("unit.measures." + measureName);
          unit.tags = unit.tags ?? [];
          unit.tags.push(testAbbr, unit.name, measureNameTranslation);
          unitCache.set(testAbbr, {
            measure: measureName,
            system: systemName,
            abbr: testAbbr,
            unit
          });
        }
      }
    }
    return unitCache;
  }
  function getUnitConverter(translate) {
    const unitCache = buildUnitCache(deepClone(allMeasures), translate);
    return new Converter(allMeasures, unitCache);
  }

  // <stdin>
  window.SCADAUnits = { getUnitConverter };
})();
