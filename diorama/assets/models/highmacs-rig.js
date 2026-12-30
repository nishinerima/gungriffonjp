// Generated from HIGH_MACS_AB.rig.json by build_diorama.py.
export default {
  "version": 3,
  "rotation": {
    "space": "bone-local",
    "unit": "degree",
    "order": "XYZ",
    "neutral": 0,
    "extended": [
      -180,
      180
    ],
    "sides": [
      "R",
      "L"
    ]
  },
  "joints": {
    "Chest": {
      "label": "胸部",
      "normal": {
        "Z": [
          -30,
          30
        ]
      }
    },
    "Head": {
      "label": "頭部",
      "normal": {
        "Z": [
          -45,
          45
        ]
      }
    },
    "Shoulder": {
      "label": "肩",
      "sided": true,
      "normal": {
        "X": [
          -35,
          0
        ],
        "Y": [
          -35,
          0
        ],
        "Z": [
          -35,
          0
        ]
      },
      "pivot": {
        "forwardDeg": [
          10,
          17
        ],
        "travelM": 0.125,
        "curve": "smoothstep"
      }
    },
    "Elbow": {
      "label": "肘",
      "sided": true,
      "normal": {
        "X": [
          -40,
          0
        ]
      },
      "pivot": {
        "forwardDeg": [
          10,
          17
        ],
        "travelM": 0.15,
        "curve": "smoothstep"
      }
    },
    "Wrist": {
      "label": "手首",
      "sided": true,
      "normal": {
        "X": [
          -20,
          20
        ],
        "Y": [
          -20,
          20
        ],
        "Z": [
          -20,
          20
        ]
      }
    },
    "Hip": {
      "label": "股関節",
      "sided": true,
      "normal": {
        "X": [
          -30,
          30
        ],
        "Y": [
          -30,
          30
        ],
        "Z": [
          -30,
          30
        ]
      }
    },
    "Knee": {
      "label": "膝",
      "sided": true,
      "normal": {
        "X": [
          0,
          60
        ]
      }
    },
    "Ankle": {
      "label": "足首",
      "sided": true,
      "normal": {
        "X": [
          -15,
          15
        ],
        "Y": [
          -15,
          15
        ],
        "Z": [
          -15,
          15
        ]
      }
    },
    "Toe": {
      "label": "つま先",
      "sided": true,
      "normal": {
        "X": [
          -10,
          10
        ]
      }
    },
    "Thruster": {
      "label": "スラスター",
      "sided": true,
      "normal": {
        "X": [
          -15,
          60
        ]
      }
    }
  },
  "linked": {
    "Wing": {
      "label": "主翼",
      "bones": [
        "Wing"
      ],
      "axis": "X",
      "normal": [
        0,
        90
      ],
      "neutral": 0,
      "sign": 1
    },
    "Flap": {
      "label": "フラペロン",
      "sided": true,
      "bones": [
        "Flap"
      ],
      "axis": "X",
      "normal": [
        -24,
        24
      ],
      "neutral": 0,
      "sign": -1
    },
    "Stub": {
      "label": "フラップ",
      "bones": [
        "Stub"
      ],
      "axis": "X",
      "normal": [
        0,
        32
      ],
      "neutral": 0,
      "sign": -1
    },
    "Rudder": {
      "label": "方向舵",
      "bones": [
        "Rudder"
      ],
      "axis": "X",
      "normal": [
        -21,
        21
      ],
      "neutral": 0,
      "sign": 1
    },
    "Upper": {
      "label": "上面吸気口",
      "bones": [
        "Upper1",
        "Upper2",
        "Upper3",
        "Upper4"
      ],
      "axis": "X",
      "normal": [
        0,
        56
      ],
      "neutral": 26,
      "sign": 1
    },
    "Rear": {
      "label": "後部吸気口",
      "bones": [
        "Rear1",
        "Rear2",
        "Rear3"
      ],
      "axis": "X",
      "normal": [
        0,
        52
      ],
      "neutral": 32,
      "sign": 1
    }
  },
  "nozzle": {
    "direction": {
      "normal": [
        0,
        360
      ],
      "extended": [
        -180,
        360
      ],
      "frontDeg": 0,
      "rightDeg": 90
    },
    "amount": {
      "normal": [
        0,
        100
      ],
      "extended": [
        -180,
        180
      ],
      "unit": "percent"
    },
    "bones": [
      "Vane0",
      "Vane1",
      "Vane2"
    ],
    "axis": "X",
    "distribution": "VN1",
    "parkedDeg": 10.1874,
    "deflectionDeg": 25,
    "ramp": 5,
    "weights": {
      "front": 0.27489446,
      "lateral": 1.03709561,
      "diagonal": 1.88635236,
      "cross": 0.51854781
    }
  }
};
