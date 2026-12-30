// scripts/build-content.mjs가 만든다. 손으로 고치지 않는다.
import type { RuleCatalog } from "../content/types";

const ports: RuleCatalog["ports"] = [
  {
    "id": "salt",
    "specials": [
      "salt",
      "fish"
    ]
  },
  {
    "id": "glass",
    "specials": [
      "glass",
      "salt"
    ]
  },
  {
    "id": "rope",
    "specials": [
      "rope",
      "oil"
    ]
  },
  {
    "id": "tea",
    "specials": [
      "tea",
      "fish"
    ]
  },
  {
    "id": "lamp",
    "specials": [
      "oil",
      "glass"
    ]
  },
  {
    "id": "net",
    "specials": [
      "rope",
      "tea"
    ]
  },
  {
    "id": "dark",
    "region": "fog",
    "specials": [
      "wax",
      "bell"
    ]
  },
  {
    "id": "candle",
    "region": "fog",
    "specials": [
      "wax",
      "tea"
    ]
  },
  {
    "id": "wreck",
    "region": "fog",
    "specials": [
      "pearl",
      "mirror"
    ]
  },
  {
    "id": "diver",
    "region": "fog",
    "specials": [
      "pearl",
      "oil"
    ]
  },
  {
    "id": "buoy",
    "region": "fog",
    "specials": [
      "bell",
      "pearl"
    ]
  },
  {
    "id": "shine",
    "region": "fog",
    "specials": [
      "mirror",
      "wax"
    ]
  },
  {
    "id": "cloud",
    "region": "far",
    "specials": [
      "cotton",
      "wind"
    ]
  },
  {
    "id": "dune",
    "region": "far",
    "specials": [
      "sand",
      "amber"
    ]
  },
  {
    "id": "tree",
    "region": "far",
    "specials": [
      "amber",
      "cotton"
    ]
  },
  {
    "id": "mill",
    "region": "far",
    "specials": [
      "wind",
      "sand"
    ]
  },
  {
    "id": "lock",
    "region": "far",
    "specials": [
      "amber",
      "wind"
    ]
  },
  {
    "id": "flat",
    "region": "far",
    "specials": [
      "sand",
      "cotton"
    ]
  },
  {
    "id": "starnet",
    "region": "off",
    "specials": [
      "scale",
      "wind"
    ]
  },
  {
    "id": "dewfall",
    "region": "off",
    "specials": [
      "dew",
      "sand"
    ]
  },
  {
    "id": "dawnstep",
    "region": "off",
    "specials": [
      "scale",
      "dew"
    ]
  }
];
const discoveries: RuleCatalog["discoveries"] = [
  {
    "id": "whale",
    "gift": {
      "kind": "part",
      "part": "hold-whale"
    }
  },
  {
    "id": "moon",
    "gift": {
      "kind": "part",
      "part": "sail-moon"
    }
  },
  {
    "id": "door",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "garden",
    "gift": {
      "kind": "goods",
      "good": "tea",
      "size": "m"
    }
  },
  {
    "id": "clock",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "library",
    "gift": {
      "kind": "goods",
      "good": "oil",
      "size": "m"
    }
  },
  {
    "id": "stairs",
    "gift": {
      "kind": "goods",
      "good": "glass",
      "size": "m"
    }
  },
  {
    "id": "kitchen",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "turtle",
    "region": "fog",
    "gift": {
      "kind": "part",
      "part": "plate-shell"
    }
  },
  {
    "id": "station",
    "region": "fog",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "theater",
    "region": "fog",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "loom",
    "region": "fog",
    "gift": {
      "kind": "goods",
      "good": "bell",
      "size": "s"
    }
  },
  {
    "id": "giant",
    "region": "fog",
    "gift": {
      "kind": "goods",
      "good": "pearl",
      "size": "s"
    }
  },
  {
    "id": "post",
    "region": "fog",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "carousel",
    "region": "fog",
    "gift": {
      "kind": "goods",
      "good": "wax",
      "size": "m"
    }
  },
  {
    "id": "upside",
    "region": "fog",
    "gift": {
      "kind": "goods",
      "good": "mirror",
      "size": "s"
    }
  },
  {
    "id": "belfry",
    "region": "fog",
    "gift": {
      "kind": "goods",
      "good": "bell",
      "size": "s"
    }
  },
  {
    "id": "cats",
    "region": "fog",
    "gift": {
      "kind": "goods",
      "good": "oil",
      "size": "m"
    }
  },
  {
    "id": "nap",
    "region": "far",
    "gift": {
      "kind": "goods",
      "good": "cotton",
      "size": "m"
    }
  },
  {
    "id": "keys",
    "region": "far",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "umbrella",
    "region": "far",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "crater",
    "region": "far",
    "gift": {
      "kind": "part",
      "part": "gun-star"
    }
  },
  {
    "id": "sock",
    "region": "far",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "board",
    "region": "far",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "orchard",
    "region": "far",
    "gift": {
      "kind": "goods",
      "good": "wind",
      "size": "s"
    }
  },
  {
    "id": "spring",
    "region": "far",
    "gift": {
      "kind": "goods",
      "good": "amber",
      "size": "m"
    }
  },
  {
    "id": "kites",
    "region": "far",
    "gift": {
      "kind": "money",
      "size": "m"
    }
  },
  {
    "id": "crabs",
    "region": "far",
    "gift": {
      "kind": "goods",
      "good": "sand",
      "size": "m"
    }
  },
  {
    "id": "rapids",
    "region": "off",
    "gift": {
      "kind": "goods",
      "good": "scale",
      "size": "s"
    }
  },
  {
    "id": "sandbar",
    "region": "off",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "paperbay",
    "region": "off",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "shadow",
    "region": "off",
    "gift": {
      "kind": "goods",
      "good": "dew",
      "size": "s"
    }
  },
  {
    "id": "echo",
    "region": "off",
    "gift": {
      "kind": "money",
      "size": "l"
    }
  },
  {
    "id": "moonpool",
    "region": "off",
    "gift": {
      "kind": "goods",
      "good": "scale",
      "size": "s"
    }
  }
];
const events: RuleCatalog["events"] = [
  {
    "id": "h-smoke",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "find": true
          },
          {
            "chance": 0.3,
            "goods": {
              "good": "fish",
              "size": "m"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "find": true
          },
          {
            "chance": 0.4
          }
        ]
      }
    ]
  },
  {
    "id": "h-gulls",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "find": true
          },
          {
            "chance": 0.5,
            "goods": {
              "good": "fish",
              "size": "m"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "find": true
          },
          {
            "chance": 0.4,
            "goods": {
              "good": "fish",
              "size": "s"
            }
          }
        ]
      }
    ]
  },
  {
    "id": "h-glint",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "find": true
          },
          {
            "chance": 0.3,
            "goods": {
              "good": "glass",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.45,
            "find": true
          },
          {
            "chance": 0.55,
            "rumor": true
          }
        ]
      }
    ]
  },
  {
    "id": "h-bell",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m",
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.85,
            "find": true
          },
          {
            "chance": 0.15,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.45,
            "find": true
          },
          {
            "chance": 0.55
          }
        ]
      }
    ]
  },
  {
    "id": "h-current",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "find": true
          },
          {
            "chance": 0.35,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "find": true
          },
          {
            "chance": 0.5
          }
        ]
      }
    ]
  },
  {
    "id": "h-shadow",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "find": true
          },
          {
            "chance": 0.35
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "find": true
          },
          {
            "chance": 0.4,
            "goods": {
              "good": "fish",
              "size": "s"
            }
          }
        ]
      }
    ]
  },
  {
    "id": "h-map",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m",
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.85,
            "find": true
          },
          {
            "chance": 0.15,
            "money": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "find": true
          },
          {
            "chance": 0.5,
            "rumor": true
          }
        ]
      }
    ]
  },
  {
    "id": "h-light",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "find": true
          },
          {
            "chance": 0.5,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "find": true
          },
          {
            "chance": 0.4,
            "money": "s"
          }
        ]
      }
    ]
  },
  {
    "id": "w-squall",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.45,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.55,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      }
    ]
  },
  {
    "id": "w-fog",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "rumor": true
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "hurt": "m"
          }
        ]
      }
    ]
  },
  {
    "id": "w-heat",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.2
          },
          {
            "chance": 0.3,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.8,
            "money": "s"
          },
          {
            "chance": 0.2
          }
        ]
      }
    ]
  },
  {
    "id": "w-swell",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.4,
            "goods": {
              "good": "fish",
              "size": "m"
            }
          },
          {
            "chance": 0.35,
            "hurt": "m"
          },
          {
            "chance": 0.25,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "fish",
              "size": "s"
            }
          },
          {
            "chance": 0.4
          }
        ]
      }
    ]
  },
  {
    "id": "w-star",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "goods": {
              "good": "glass",
              "size": "m"
            }
          },
          {
            "chance": 0.2,
            "hurt": "s"
          },
          {
            "chance": 0.15
          }
        ]
      }
    ]
  },
  {
    "id": "w-rainbow",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "l"
          },
          {
            "chance": 0.2
          },
          {
            "chance": 0.3,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      }
    ]
  },
  {
    "id": "d-barrel",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.1
          },
          {
            "chance": 0.3,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "s"
          },
          {
            "chance": 0.5
          }
        ]
      }
    ]
  },
  {
    "id": "d-raft",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.9,
            "money": "l"
          },
          {
            "chance": 0.1,
            "rumor": true
          }
        ]
      }
    ]
  },
  {
    "id": "d-net",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.3,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.5,
            "hurt": "m"
          }
        ]
      }
    ]
  },
  {
    "id": "d-letter",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "rumor": true
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.8,
            "money": "l"
          },
          {
            "chance": 0.2
          }
        ]
      }
    ]
  },
  {
    "id": "d-crate",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.35,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.35,
            "lose": "s"
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.85,
            "money": "l"
          },
          {
            "chance": 0.15,
            "rumor": true
          }
        ]
      }
    ]
  },
  {
    "id": "s-trader",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s",
            "rumor": true
          },
          {
            "chance": 0.4,
            "goods": {
              "good": "any",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.4
          }
        ]
      }
    ]
  },
  {
    "id": "s-ferry",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "m"
          },
          {
            "chance": 0.1
          },
          {
            "chance": 0.3,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.7,
            "money": "s"
          },
          {
            "chance": 0.3,
            "rumor": true
          }
        ]
      }
    ]
  },
  {
    "id": "s-race",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.5,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4,
            "rumor": true
          }
        ]
      }
    ]
  },
  {
    "id": "s-peddler",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.3,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 0.4,
            "goods": {
              "good": "any",
              "size": "l"
            }
          },
          {
            "chance": 0.6
          }
        ]
      }
    ]
  },
  {
    "id": "s-choir",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.55,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.15
          },
          {
            "chance": 0.3,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.8,
            "rumor": true
          },
          {
            "chance": 0.2
          }
        ]
      }
    ]
  },
  {
    "id": "d-keg",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.45,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.4,
            "lose": "m"
          },
          {
            "chance": 0.15
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "s"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "d-chest",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.35,
            "money": "l"
          },
          {
            "chance": 0.65,
            "hurt": "l"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.9,
            "money": "m"
          },
          {
            "chance": 0.1
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "d-seal",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.45,
            "goods": {
              "good": "fish",
              "size": "m"
            }
          },
          {
            "chance": 0.35,
            "hurt": "s"
          },
          {
            "chance": 0.2
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.8,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.2
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "d-bottles",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.4,
            "money": "m"
          },
          {
            "chance": 0.35,
            "lose": "s"
          },
          {
            "chance": 0.25
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "rumor": true
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "s-dice",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "l"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "s-leak",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.45,
            "goods": {
              "good": "any",
              "size": "l"
            }
          },
          {
            "chance": 0.35,
            "hurt": "m"
          },
          {
            "chance": 0.2
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.7,
            "money": "s"
          },
          {
            "chance": 0.3,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "s-toll",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.55,
            "money": "l"
          },
          {
            "chance": 0.45,
            "lose": "m"
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.8,
            "rumor": true
          },
          {
            "chance": 0.2
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "s-wedding",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "ms": "m",
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.55,
            "money": "l"
          },
          {
            "chance": 0.3,
            "lose": "s"
          },
          {
            "chance": 0.15
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.4,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-lantern",
    "region": "fog",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "find": true
          },
          {
            "chance": 0.35,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.55,
            "find": true
          },
          {
            "chance": 0.45
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-whistle",
    "region": "fog",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m",
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.85,
            "find": true
          },
          {
            "chance": 0.15,
            "goods": {
              "good": "any",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "find": true
          },
          {
            "chance": 0.5,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-bird",
    "region": "fog",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "find": true
          },
          {
            "chance": 0.4,
            "money": "m"
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.4,
            "find": true
          },
          {
            "chance": 0.6
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-bubbles",
    "region": "fog",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "find": true
          },
          {
            "chance": 0.3,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "find": true
          },
          {
            "chance": 0.2,
            "goods": {
              "good": "pearl",
              "size": "s"
            }
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-mountain",
    "region": "fog",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "find": true
          },
          {
            "chance": 0.35
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "find": true
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-milk",
    "region": "fog",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.5,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-ice",
    "region": "fog",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.4,
            "goods": {
              "good": "mirror",
              "size": "s"
            }
          },
          {
            "chance": 0.6,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.7,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-echo",
    "region": "fog",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.5,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "rumor": true
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-glow",
    "region": "fog",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.4,
            "goods": {
              "good": "pearl",
              "size": "m"
            }
          },
          {
            "chance": 0.4,
            "lose": "s"
          },
          {
            "chance": 0.2
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-ghostnet",
    "region": "fog",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.45,
            "goods": {
              "good": "wax",
              "size": "m"
            }
          },
          {
            "chance": 0.55,
            "hurt": "m",
            "lose": "s"
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "any",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-supper",
    "region": "fog",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "any",
              "size": "l"
            }
          },
          {
            "chance": 0.5,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "rumor": true
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-mirror",
    "region": "fog",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.3,
            "goods": {
              "good": "mirror",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "hurt": "s"
          },
          {
            "chance": 0.2
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 0.9,
            "money": "m"
          },
          {
            "chance": 0.1
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-jelly",
    "region": "fog",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.35,
            "goods": {
              "good": "oil",
              "size": "m"
            }
          },
          {
            "chance": 0.65,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.9,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.1
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-smuggler",
    "region": "fog",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "smuggler",
        "outcomes": []
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.3,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-raider",
    "region": "fog",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "raider",
        "outcomes": []
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-gunner",
    "region": "fog",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "gunner",
        "outcomes": []
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-ghost",
    "region": "fog",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "ghost",
        "outcomes": []
      },
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 1,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-red",
    "region": "fog",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "red",
        "outcomes": []
      },
      {
        "cost": {
          "money": "l"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-redwave",
    "region": "fog",
    "kind": "ship",
    "friend": "red",
    "choices": [
      {
        "cost": {
          "money": "s"
        },
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "any",
              "size": "l"
            }
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 1,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-redstew",
    "region": "fog",
    "kind": "ship",
    "friend": "red",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.5,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "any",
              "size": "m"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "f-redrace",
    "region": "fog",
    "kind": "ship",
    "friend": "red",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.55,
            "money": "l"
          },
          {
            "chance": 0.45,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "any",
              "size": "m"
            }
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-flock",
    "region": "far",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.55,
            "clue": true
          },
          {
            "chance": 0.45,
            "goods": {
              "good": "any",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "s"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "pilot",
        "outcomes": [
          {
            "chance": 1,
            "clue": true
          }
        ]
      }
    ]
  },
  {
    "id": "x-mapraft",
    "region": "far",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 1,
            "clue": true
          }
        ]
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 0.8,
            "clue": true
          },
          {
            "chance": 0.2,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-twosun",
    "region": "far",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "clue": true
          },
          {
            "chance": 0.3,
            "goods": {
              "good": "sand",
              "size": "s"
            }
          },
          {
            "chance": 0.2,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.45,
            "clue": true
          },
          {
            "chance": 0.55
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-song",
    "region": "far",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "clue": true
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.4,
            "clue": true
          },
          {
            "chance": 0.35
          },
          {
            "chance": 0.25,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-buoy",
    "region": "far",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "clue": true
          },
          {
            "chance": 0.4,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.55,
            "money": "m"
          },
          {
            "chance": 0.45,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "purser",
        "outcomes": [
          {
            "chance": 1,
            "clue": true
          }
        ]
      }
    ]
  },
  {
    "id": "x-sandbar",
    "region": "far",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "clue": true
          },
          {
            "chance": 0.3,
            "money": "m"
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "clue": true
          },
          {
            "chance": 0.4,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-starfall",
    "region": "far",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "sand",
              "size": "s"
            }
          },
          {
            "chance": 0.4,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "sand",
              "size": "s"
            }
          },
          {
            "chance": 0.4,
            "money": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "gunner",
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "sand",
              "size": "s"
            }
          }
        ]
      }
    ]
  },
  {
    "id": "x-calm",
    "region": "far",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6
          },
          {
            "chance": 0.4,
            "goods": {
              "good": "amber",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "m"
          },
          {
            "chance": 0.4,
            "rumor": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "pilot",
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "wind",
              "size": "s"
            }
          }
        ]
      }
    ]
  },
  {
    "id": "x-wall",
    "region": "far",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "wind",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.35,
            "clue": true
          },
          {
            "chance": 0.65
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-crates",
    "region": "far",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1,
            "money": "l"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "purser",
        "outcomes": [
          {
            "chance": 1,
            "money": "l"
          }
        ]
      }
    ]
  },
  {
    "id": "x-egg",
    "region": "far",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "amber",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1,
            "money": "m"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "doctor",
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "amber",
              "size": "s"
            }
          }
        ]
      }
    ]
  },
  {
    "id": "x-fire",
    "region": "far",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "oil",
              "size": "m"
            }
          },
          {
            "chance": 0.4,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "rumor": true
          },
          {
            "chance": 0.5,
            "money": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-bottles",
    "region": "far",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "wind",
              "size": "s"
            }
          },
          {
            "chance": 0.4,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "cotton",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-market",
    "region": "far",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "goods": {
              "good": "sand",
              "size": "s"
            }
          },
          {
            "chance": 0.35,
            "goods": {
              "good": "any",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.35,
            "rumor": true
          },
          {
            "chance": 0.65,
            "clue": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "money": "s"
        },
        "role": "purser",
        "outcomes": [
          {
            "chance": 1,
            "goods": {
              "good": "wind",
              "size": "s"
            }
          }
        ]
      }
    ]
  },
  {
    "id": "x-sick",
    "region": "far",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "m"
          },
          {
            "chance": 0.4,
            "rumor": true
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1,
            "clue": true
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "doctor",
        "outcomes": [
          {
            "chance": 1,
            "money": "l"
          }
        ]
      }
    ]
  },
  {
    "id": "x-patrol",
    "region": "far",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "clue": true
          },
          {
            "chance": 0.35,
            "rumor": true
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 1,
            "money": "m"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-shell",
    "region": "far",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "shell",
        "outcomes": []
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "role": "gunner",
        "outcomes": [
          {
            "chance": 0.7,
            "goods": {
              "good": "amber",
              "size": "s"
            }
          },
          {
            "chance": 0.3,
            "hurt": "s"
          }
        ]
      }
    ]
  },
  {
    "id": "x-twin",
    "region": "far",
    "kind": "ship",
    "choices": [
      {
        "cost": {},
        "fight": "twin",
        "outcomes": []
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "x-land",
    "region": "far",
    "kind": "land",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0,
            "find": true
          },
          {
            "chance": 0.3333333333333333,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.3333333333333333,
            "goods": {
              "good": "any",
              "size": "m"
            }
          },
          {
            "chance": 0.3333333333333333,
            "goods": {
              "good": "any",
              "size": "m"
            }
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0,
            "find": true
          },
          {
            "chance": 0.3333333333333333,
            "money": "s"
          },
          {
            "chance": 0.3333333333333333,
            "money": "s"
          },
          {
            "chance": 0.3333333333333333,
            "money": "s"
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0,
            "find": true
          },
          {
            "chance": 0.5,
            "look": true
          },
          {
            "chance": 0.5,
            "look": true
          },
          {
            "chance": 0,
            "look": true,
            "near": true
          }
        ]
      }
    ]
  },
  {
    "id": "o-starfall",
    "region": "off",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "scale",
              "size": "s"
            }
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-twosuns",
    "region": "off",
    "kind": "horizon",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.5,
            "money": "m"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.7,
            "money": "s"
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-paperboats",
    "region": "off",
    "kind": "horizon",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.6,
            "money": "s"
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.55,
            "goods": {
              "good": "cotton",
              "size": "m"
            }
          },
          {
            "chance": 0.45
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-window",
    "region": "off",
    "kind": "horizon",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "money": "s"
          },
          {
            "chance": 0.5
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.55,
            "money": "m"
          },
          {
            "chance": 0.45
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-uprain",
    "region": "off",
    "kind": "weather",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.55,
            "goods": {
              "good": "dew",
              "size": "s"
            }
          },
          {
            "chance": 0.45
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.6,
            "money": "m"
          },
          {
            "chance": 0.4,
            "hurt": "m"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-napwind",
    "region": "off",
    "kind": "weather",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.55,
            "goods": {
              "good": "wind",
              "size": "s"
            }
          },
          {
            "chance": 0.45,
            "lose": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "money": "m"
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-clockbox",
    "region": "off",
    "kind": "drift",
    "choices": [
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "sand",
              "size": "m"
            }
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.55,
            "money": "m"
          },
          {
            "chance": 0.45,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-ladder",
    "region": "off",
    "kind": "drift",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0.5,
            "goods": {
              "good": "amber",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "hurt": "s"
          }
        ]
      },
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.6,
            "money": "m"
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-mapmaker",
    "region": "off",
    "kind": "ship",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.65,
            "money": "m"
          },
          {
            "chance": 0.35
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.6,
            "goods": {
              "good": "sand",
              "size": "s"
            }
          },
          {
            "chance": 0.4
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-lampboat",
    "region": "off",
    "kind": "ship",
    "friend": "lamp",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0.7,
            "money": "m"
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {
          "supply": 1
        },
        "outcomes": [
          {
            "chance": 0.7,
            "goods": {
              "good": "cotton",
              "size": "s"
            }
          },
          {
            "chance": 0.3
          }
        ]
      },
      {
        "cost": {},
        "pass": true,
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "o-land",
    "region": "off",
    "kind": "land",
    "choices": [
      {
        "cost": {
          "ms": "s"
        },
        "outcomes": [
          {
            "chance": 0,
            "find": true
          },
          {
            "chance": 0.5,
            "goods": {
              "good": "any",
              "size": "s"
            }
          },
          {
            "chance": 0.5,
            "goods": {
              "good": "any",
              "size": "s"
            }
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0,
            "find": true
          },
          {
            "chance": 0.5,
            "money": "s"
          },
          {
            "chance": 0.5,
            "money": "s"
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 0,
            "find": true
          },
          {
            "chance": 1,
            "look": true
          }
        ]
      }
    ]
  },
  {
    "id": "w-redfox",
    "region": "fog",
    "kind": "ship",
    "only": true,
    "choices": [
      {
        "cost": {},
        "fight": "redfox",
        "outcomes": []
      },
      {
        "cost": {
          "money": "l"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "w-redhook",
    "region": "fog",
    "kind": "ship",
    "only": true,
    "choices": [
      {
        "cost": {},
        "fight": "redhook",
        "outcomes": []
      },
      {
        "cost": {
          "money": "l"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "w-reddrum",
    "region": "far",
    "kind": "ship",
    "only": true,
    "choices": [
      {
        "cost": {},
        "fight": "reddrum",
        "outcomes": []
      },
      {
        "cost": {
          "money": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {
          "ms": "m"
        },
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "last-trade",
    "kind": "last",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "last-promise",
    "kind": "last",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  },
  {
    "id": "last-fleet",
    "kind": "last",
    "choices": [
      {
        "cost": {},
        "fight": "redflag",
        "outcomes": []
      }
    ]
  },
  {
    "id": "last-chart",
    "kind": "last",
    "choices": [
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      },
      {
        "cost": {},
        "outcomes": [
          {
            "chance": 1
          }
        ]
      }
    ]
  }
];
const tellers: RuleCatalog["tellers"] = [
  {
    "id": "t-ledger",
    "lie": 0
  },
  {
    "id": "t-cook",
    "lie": 0.1
  },
  {
    "id": "t-sailor",
    "lie": 0.2
  },
  {
    "id": "t-barber",
    "lie": 0.3
  },
  {
    "id": "t-cousin",
    "lie": 0.4
  }
];
const jobs: RuleCatalog["jobs"] = [
  {
    "id": "c-chairs",
    "kind": "carry"
  },
  {
    "id": "c-bell",
    "kind": "carry"
  },
  {
    "id": "c-pickles",
    "kind": "carry"
  },
  {
    "id": "c-portrait",
    "kind": "carry"
  },
  {
    "id": "g-feast",
    "kind": "fetch"
  },
  {
    "id": "g-bet",
    "kind": "fetch"
  },
  {
    "id": "g-repair",
    "kind": "fetch"
  },
  {
    "id": "g-secret",
    "kind": "fetch"
  },
  {
    "id": "r-aunt",
    "kind": "ride"
  },
  {
    "id": "r-poet",
    "kind": "ride"
  },
  {
    "id": "r-chef",
    "kind": "ride"
  },
  {
    "id": "r-kid",
    "kind": "ride"
  },
  {
    "id": "c-clock",
    "kind": "carry"
  },
  {
    "id": "c-kite",
    "kind": "carry"
  },
  {
    "id": "c-books",
    "kind": "carry"
  },
  {
    "id": "c-statue",
    "kind": "carry"
  },
  {
    "id": "g-school",
    "kind": "fetch"
  },
  {
    "id": "g-ghost",
    "kind": "fetch"
  },
  {
    "id": "g-contest",
    "kind": "fetch"
  },
  {
    "id": "g-gift",
    "kind": "fetch"
  },
  {
    "id": "r-twins",
    "kind": "ride"
  },
  {
    "id": "r-judge",
    "kind": "ride"
  },
  {
    "id": "r-fortune",
    "kind": "ride"
  },
  {
    "id": "r-actor",
    "kind": "ride"
  },
  {
    "id": "c-fogjar",
    "region": "fog",
    "kind": "carry"
  },
  {
    "id": "c-candle",
    "region": "fog",
    "kind": "carry"
  },
  {
    "id": "c-shell",
    "region": "fog",
    "kind": "carry"
  },
  {
    "id": "g-lantern",
    "region": "fog",
    "kind": "fetch"
  },
  {
    "id": "g-diver",
    "region": "fog",
    "kind": "fetch"
  },
  {
    "id": "g-museum",
    "region": "fog",
    "kind": "fetch"
  },
  {
    "id": "r-ghost",
    "region": "fog",
    "kind": "ride"
  },
  {
    "id": "r-painter",
    "region": "fog",
    "kind": "ride"
  },
  {
    "id": "h-smuggler",
    "region": "fog",
    "kind": "hunt",
    "foe": "smuggler"
  },
  {
    "id": "h-raider",
    "region": "fog",
    "kind": "hunt",
    "foe": "raider"
  },
  {
    "id": "h-gunner",
    "region": "fog",
    "kind": "hunt",
    "foe": "gunner"
  },
  {
    "id": "h-red",
    "region": "fog",
    "kind": "hunt",
    "foe": "red"
  },
  {
    "id": "s-red-barrel",
    "region": "fog",
    "kind": "carry",
    "side": {
      "up": "red",
      "down": "blue"
    }
  },
  {
    "id": "s-red-curtain",
    "region": "fog",
    "kind": "carry",
    "side": {
      "up": "red",
      "down": "lamp"
    }
  },
  {
    "id": "s-blue-chest",
    "region": "fog",
    "kind": "carry",
    "side": {
      "up": "blue",
      "down": "red"
    }
  },
  {
    "id": "s-blue-map",
    "region": "fog",
    "kind": "carry",
    "side": {
      "up": "blue",
      "down": "lamp"
    }
  },
  {
    "id": "s-lamp-glass",
    "region": "fog",
    "kind": "carry",
    "side": {
      "up": "lamp",
      "down": "red"
    }
  },
  {
    "id": "s-lamp-oil",
    "region": "fog",
    "kind": "carry",
    "side": {
      "up": "lamp",
      "down": "blue"
    }
  },
  {
    "id": "c-sapling",
    "region": "far",
    "kind": "carry"
  },
  {
    "id": "c-lamb",
    "region": "far",
    "kind": "carry"
  },
  {
    "id": "c-skykite",
    "region": "far",
    "kind": "carry"
  },
  {
    "id": "g-scope",
    "region": "far",
    "kind": "fetch"
  },
  {
    "id": "g-cookoff",
    "region": "far",
    "kind": "fetch"
  },
  {
    "id": "g-neighbor",
    "region": "far",
    "kind": "fetch"
  },
  {
    "id": "r-sleeper",
    "region": "far",
    "kind": "ride"
  },
  {
    "id": "r-rivals",
    "region": "far",
    "kind": "ride"
  },
  {
    "id": "h-shell",
    "region": "far",
    "kind": "hunt",
    "foe": "shell"
  },
  {
    "id": "h-twin",
    "region": "far",
    "kind": "hunt",
    "foe": "twin"
  },
  {
    "id": "c-firstlight",
    "region": "off",
    "kind": "carry"
  },
  {
    "id": "g-ordinary",
    "region": "off",
    "kind": "fetch"
  },
  {
    "id": "r-sleepless",
    "region": "off",
    "kind": "ride"
  },
  {
    "id": "h-redfox",
    "region": "fog",
    "kind": "hunt",
    "foe": "redfox",
    "only": true
  },
  {
    "id": "h-redhook",
    "region": "fog",
    "kind": "hunt",
    "foe": "redhook",
    "only": true
  },
  {
    "id": "h-reddrum",
    "region": "far",
    "kind": "hunt",
    "foe": "reddrum",
    "only": true
  }
];

export const frameRules: Omit<RuleCatalog, "naming"> = { ports, discoveries, events, tellers, jobs };
export const gameRules: RuleCatalog = { ports, discoveries, events, tellers, jobs, naming: {
  "heads": {
    "length": 40
  },
  "last": [
    [
      "샛별",
      "은하수",
      "노을",
      "무지개",
      "별똥별",
      "첫별",
      "밤하늘",
      "뭉게구름",
      "달무리",
      "새벽빛",
      "햇무리",
      "별자리"
    ],
    [
      "다함께",
      "한솥밥",
      "어깨동무",
      "단짝",
      "웃음",
      "합창",
      "손뼉",
      "약속",
      "둘러앉은",
      "우리들",
      "마중",
      "새끼손가락"
    ],
    [
      "먼길",
      "첫걸음",
      "닻줄",
      "나침반",
      "발자국",
      "굽이굽이",
      "천천히",
      "여기까지",
      "돌고돌아",
      "뱃노래",
      "물길",
      "되돌이"
    ]
  ],
  "lastTail": "끝섬"
} };
