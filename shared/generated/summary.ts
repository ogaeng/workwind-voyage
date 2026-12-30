// scripts/build-content.mjs가 만든다. 손으로 고치지 않는다.
import type { Locale } from "../copy/locale";
import type { SummarySource } from "../copy/summary";

export const summaries: Readonly<Record<Locale, SummarySource>> = {
  "ko": {
    "ports": [
      {
        "id": "salt",
        "name": "소금섬",
        "dim": "짠내 나는 곳"
      },
      {
        "id": "glass",
        "name": "유리만",
        "dim": "모래 굽는 곳"
      },
      {
        "id": "rope",
        "name": "밧줄골",
        "dim": "줄이 늘어선 데"
      },
      {
        "id": "tea",
        "name": "찻잔섬",
        "dim": "김이 오르는 곳"
      },
      {
        "id": "lamp",
        "name": "등불항",
        "dim": "불빛 보이는 데"
      },
      {
        "id": "net",
        "name": "그물목",
        "dim": "그물 널린 데"
      },
      {
        "id": "dark",
        "name": "종소리항",
        "dim": "종 울리는 곳"
      },
      {
        "id": "candle",
        "name": "촛불골",
        "dim": "촛불 켜진 굴"
      },
      {
        "id": "wreck",
        "name": "배지붕항",
        "dim": "배 뒤집힌 데"
      },
      {
        "id": "diver",
        "name": "숨비포",
        "dim": "물속 오가는 데"
      },
      {
        "id": "buoy",
        "name": "둥실만",
        "dim": "둥둥 뜬 마을"
      },
      {
        "id": "shine",
        "name": "거울벼랑",
        "dim": "빛 비추는 벼랑"
      },
      {
        "id": "cloud",
        "name": "구름울",
        "dim": "구름 기르는 산"
      },
      {
        "id": "dune",
        "name": "별언덕",
        "dim": "모래 빛나는 곳"
      },
      {
        "id": "tree",
        "name": "큰나무항",
        "dim": "가지 위 마을"
      },
      {
        "id": "mill",
        "name": "바람고개",
        "dim": "풍차 도는 언덕"
      },
      {
        "id": "lock",
        "name": "물문항",
        "dim": "바다가 층진 곳"
      },
      {
        "id": "flat",
        "name": "하늘뜰",
        "dim": "하늘 비추는 물"
      },
      {
        "id": "starnet",
        "name": "별그물",
        "dim": "별 건지는 나루"
      },
      {
        "id": "dewfall",
        "name": "이슬받이",
        "dim": "이슬 모으는 곳"
      },
      {
        "id": "dawnstep",
        "name": "새벽문턱",
        "dim": "하루의 첫 부두"
      }
    ],
    "events": [
      {
        "id": "h-smoke",
        "pill": "낯선 연기"
      },
      {
        "id": "h-gulls",
        "pill": "갈매기 떼"
      },
      {
        "id": "h-glint",
        "pill": "반짝이는 빛"
      },
      {
        "id": "h-bell",
        "pill": "낯선 종소리"
      },
      {
        "id": "h-current",
        "pill": "낯선 물살"
      },
      {
        "id": "h-shadow",
        "pill": "물 밑 그림자"
      },
      {
        "id": "h-map",
        "pill": "낡은 쪽지"
      },
      {
        "id": "h-light",
        "pill": "깜빡이는 빛"
      },
      {
        "id": "w-squall",
        "pill": "먹구름 온다"
      },
      {
        "id": "w-fog",
        "pill": "짙은 안개"
      },
      {
        "id": "w-heat",
        "pill": "바람 없는 땡볕"
      },
      {
        "id": "w-swell",
        "pill": "산만 한 너울"
      },
      {
        "id": "w-star",
        "pill": "별똥별이다!"
      },
      {
        "id": "w-rainbow",
        "pill": "바다 위 무지개"
      },
      {
        "id": "d-barrel",
        "pill": "떠다니는 통"
      },
      {
        "id": "d-raft",
        "pill": "닭이 탄 뗏목"
      },
      {
        "id": "d-net",
        "pill": "엉킨 그물"
      },
      {
        "id": "d-letter",
        "pill": "유리병 편지"
      },
      {
        "id": "d-crate",
        "pill": "떠밀린 상자"
      },
      {
        "id": "s-trader",
        "pill": "목마른 상선"
      },
      {
        "id": "s-ferry",
        "pill": "길 잃은 배"
      },
      {
        "id": "s-race",
        "pill": "경주 제안"
      },
      {
        "id": "s-peddler",
        "pill": "떠돌이 장수"
      },
      {
        "id": "s-choir",
        "pill": "합창하는 배"
      },
      {
        "id": "d-keg",
        "pill": "봉인된 술통"
      },
      {
        "id": "d-chest",
        "pill": "잠긴 궤짝"
      },
      {
        "id": "d-seal",
        "pill": "걸린 물개"
      },
      {
        "id": "d-bottles",
        "pill": "묶인 유리병"
      },
      {
        "id": "s-dice",
        "pill": "주사위 내기"
      },
      {
        "id": "s-leak",
        "pill": "물 새는 상선"
      },
      {
        "id": "s-toll",
        "pill": "바다 통행료"
      },
      {
        "id": "s-wedding",
        "pill": "선상 혼례"
      },
      {
        "id": "f-lantern",
        "pill": "안개 속 등불"
      },
      {
        "id": "f-whistle",
        "pill": "세 번 울린 고동"
      },
      {
        "id": "f-bird",
        "pill": "뱃머리 흰 새"
      },
      {
        "id": "f-bubbles",
        "pill": "물 밑 거품 줄기"
      },
      {
        "id": "f-mountain",
        "pill": "안개 속 산 그림자"
      },
      {
        "id": "f-milk",
        "pill": "우윳빛 짙은 안개"
      },
      {
        "id": "f-ice",
        "pill": "얼음 속 거울"
      },
      {
        "id": "f-echo",
        "pill": "엉뚱한 메아리"
      },
      {
        "id": "f-glow",
        "pill": "파랗게 빛나는 물"
      },
      {
        "id": "f-ghostnet",
        "pill": "주인 없는 그물"
      },
      {
        "id": "f-supper",
        "pill": "김 나는 빈 쪽배"
      },
      {
        "id": "f-mirror",
        "pill": "물에 뜬 큰 거울"
      },
      {
        "id": "f-jelly",
        "pill": "빛나는 해파리 떼"
      },
      {
        "id": "f-smuggler",
        "pill": "불 끈 밀수선"
      },
      {
        "id": "f-raider",
        "pill": "갈고리 해적"
      },
      {
        "id": "f-gunner",
        "pill": "대포 자랑 배"
      },
      {
        "id": "f-ghost",
        "pill": "속 비치는 유령선"
      },
      {
        "id": "f-red",
        "pill": "붉은 돛이다!"
      },
      {
        "id": "f-redwave",
        "pill": "손 흔드는 해적"
      },
      {
        "id": "f-redstew",
        "pill": "붉은 돛 요리사"
      },
      {
        "id": "f-redrace",
        "pill": "신참들의 내기"
      },
      {
        "id": "x-flock",
        "pill": "화살표 새 떼"
      },
      {
        "id": "x-mapraft",
        "pill": "해도 그리는 뗏목"
      },
      {
        "id": "x-twosun",
        "pill": "수평선의 두 해"
      },
      {
        "id": "x-song",
        "pill": "고래의 노랫소리"
      },
      {
        "id": "x-buoy",
        "pill": "낙서 가득한 부표"
      },
      {
        "id": "x-sandbar",
        "pill": "모래톱 위의 잔치"
      },
      {
        "id": "x-starfall",
        "pill": "한낮의 별 소나기"
      },
      {
        "id": "x-calm",
        "pill": "유리판 같은 바다"
      },
      {
        "id": "x-wall",
        "pill": "먹구름의 높은 벽"
      },
      {
        "id": "x-crates",
        "pill": "줄줄이 뜬 궤짝"
      },
      {
        "id": "x-egg",
        "pill": "물 위의 집채 알"
      },
      {
        "id": "x-fire",
        "pill": "떠가는 모닥불"
      },
      {
        "id": "x-bottles",
        "pill": "회오리 든 병들"
      },
      {
        "id": "x-market",
        "pill": "바다 위 장터 배"
      },
      {
        "id": "x-sick",
        "pill": "멀미 난 배"
      },
      {
        "id": "x-patrol",
        "pill": "등대지기 순찰선"
      },
      {
        "id": "x-shell",
        "pill": "길 막은 껍데기 배"
      },
      {
        "id": "x-twin",
        "pill": "흉내 내는 거울 배"
      },
      {
        "id": "x-land",
        "pill": "해도에 찍은 자리"
      },
      {
        "id": "o-starfall",
        "pill": "별이 떨어졌다"
      },
      {
        "id": "o-twosuns",
        "pill": "해가 둘이다"
      },
      {
        "id": "o-paperboats",
        "pill": "줄지은 종이배"
      },
      {
        "id": "o-window",
        "pill": "바다 위 창문"
      },
      {
        "id": "o-uprain",
        "pill": "거꾸로 오는 비"
      },
      {
        "id": "o-napwind",
        "pill": "낮잠 든 바람"
      },
      {
        "id": "o-clockbox",
        "pill": "째깍대는 상자"
      },
      {
        "id": "o-ladder",
        "pill": "하늘 사다리"
      },
      {
        "id": "o-mapmaker",
        "pill": "지도 그리는 배"
      },
      {
        "id": "o-lampboat",
        "pill": "등대지기 돛배"
      },
      {
        "id": "o-land",
        "pill": "빈 지도의 한 칸"
      },
      {
        "id": "w-redfox",
        "pill": "여우 깃발이다!"
      },
      {
        "id": "w-redhook",
        "pill": "갈고리 깃발이다!"
      },
      {
        "id": "w-reddrum",
        "pill": "북소리가 들린다!"
      },
      {
        "id": "last-trade",
        "pill": "큰 장날이 섰다"
      },
      {
        "id": "last-promise",
        "pill": "모닥불이 보인다"
      },
      {
        "id": "last-fleet",
        "pill": "기함이 나타났다"
      },
      {
        "id": "last-chart",
        "pill": "지도의 끝"
      }
    ],
    "text": {
      "appName": "일바람 항해",
      "openVoyage": "항해 보기",
      "openVoyageTab": "항해 탭 열기",
      "untitled": "이름 없는 작업",
      "label/somePort": "항구",
      "label/fighting": "전투 중",
      "notice/confirm": "확인",
      "notice/partial": "일부 작업을 확인하지 못했습니다.",
      "notice/prefsFailed": "절전 설정을 저장하지 못했습니다.",
      "notice/unavailable": "항해를 열지 못했습니다. Orca에서 플러그인과 저장 폴더를 확인해 주세요.",
      "buttons/reopen": "다시 열기",
      "problem/broken": "저장된 항해를 읽지 못해 새로 시작했습니다. 읽지 못한 파일은 지우지 않고 따로 두었습니다.",
      "problem/newer": "더 새로운 버전에서 저장한 항해입니다. 플러그인을 업데이트하면 다시 열립니다. 파일은 그대로 있습니다.",
      "problem/unsaved": "지금 항해를 저장하지 못하고 있습니다. 디스크 공간과 권한을 확인해 주세요.",
      "problem/retire": "저장하지 못해 은퇴를 미뤘습니다. 디스크 공간과 권한을 확인하고 다시 눌러 주세요.",
      "problem/offline": "서버와 연결이 끊겼습니다. 다시 연결되면 자동으로 이어집니다.",
      "label/sailing": "{port}까지 {minutes}분",
      "label/offPort": "{port} 앞바다",
      "label/docked": "{port} 정박 중",
      "label/arrived": "{port} 도착",
      "notice/waiting/more": "응답 대기 · {title} 외 {count}건",
      "notice/waiting/only": "응답 대기 · {title}",
      "notice/done/more": "완료 · {title} 외 {count}건",
      "notice/done/only": "완료 · {title}",
      "notice/asking/more": "승인 대기 · {title} 외 {count}건",
      "notice/asking/only": "승인 대기 · {title}",
      "notice/anonymous": "작업 {id}"
    }
  },
  "en": {
    "ports": [
      {
        "id": "salt",
        "name": "Salt Isle",
        "dim": "Briny Air"
      },
      {
        "id": "glass",
        "name": "Glass Bay",
        "dim": "Where Sand Bakes",
        "shortDim": "Sand Kilns"
      },
      {
        "id": "rope",
        "name": "Rope Vale",
        "dim": "Lined with Cord",
        "shortDim": "Cord Lines"
      },
      {
        "id": "tea",
        "name": "Teacup Isle",
        "dim": "Rising Steam",
        "shortDim": "Steaming"
      },
      {
        "id": "lamp",
        "name": "Lamp Port",
        "dim": "Distant Glow",
        "shortDim": "Faint Glow"
      },
      {
        "id": "net",
        "name": "Net Strait",
        "dim": "Drying Nets"
      },
      {
        "id": "dark",
        "name": "Bellport",
        "dim": "Distant Chimes",
        "shortDim": "Chimes"
      },
      {
        "id": "candle",
        "name": "Candle Cove",
        "dim": "Candlelit Cave",
        "shortDim": "Lit Cave"
      },
      {
        "id": "wreck",
        "name": "Hullroof",
        "dim": "Upturned Boats",
        "shortDim": "Keels Up"
      },
      {
        "id": "diver",
        "name": "Sumbi Cove",
        "dim": "Diving Waters",
        "shortDim": "Dive Spot"
      },
      {
        "id": "buoy",
        "name": "Buoy Bay",
        "dim": "Floating Town",
        "shortDim": "Afloat"
      },
      {
        "id": "shine",
        "name": "Mirror Cliff",
        "dim": "Sunbeam Cliff",
        "shortDim": "Sun Crag"
      },
      {
        "id": "cloud",
        "name": "Cloudfold",
        "dim": "Cloudmaker Peak",
        "shortDim": "Cloud Peak"
      },
      {
        "id": "dune",
        "name": "Stardune",
        "dim": "Glinting Sands",
        "shortDim": "Glint Sand"
      },
      {
        "id": "tree",
        "name": "Treeport",
        "dim": "Town in the Boughs",
        "shortDim": "Bough Town"
      },
      {
        "id": "mill",
        "name": "Windhill",
        "dim": "Spinning Mills",
        "shortDim": "Mill Hill"
      },
      {
        "id": "lock",
        "name": "Lockport",
        "dim": "Stepped Seas",
        "shortDim": "Sea Steps"
      },
      {
        "id": "flat",
        "name": "Skyflats",
        "dim": "Mirrored Waters",
        "shortDim": "Mirror Sea"
      },
      {
        "id": "starnet",
        "name": "Starnet",
        "dim": "Star-Scoop Pier",
        "shortDim": "Scoop Pier"
      },
      {
        "id": "dewfall",
        "name": "Dewfall",
        "dim": "Where Dew Gathers",
        "shortDim": "Dew Cloths"
      },
      {
        "id": "dawnstep",
        "name": "Dawnstep",
        "dim": "Day's First Pier",
        "shortDim": "First Pier"
      }
    ],
    "events": [
      {
        "id": "h-smoke",
        "pill": "Stray Smoke"
      },
      {
        "id": "h-gulls",
        "pill": "Gulls Ahead"
      },
      {
        "id": "h-glint",
        "pill": "Bright Glint"
      },
      {
        "id": "h-bell",
        "pill": "Strange Bell"
      },
      {
        "id": "h-current",
        "pill": "Odd Current"
      },
      {
        "id": "h-shadow",
        "pill": "Deep Shadow"
      },
      {
        "id": "h-map",
        "pill": "Old Note"
      },
      {
        "id": "h-light",
        "pill": "Signal Light"
      },
      {
        "id": "w-squall",
        "pill": "Storm Cloud"
      },
      {
        "id": "w-fog",
        "pill": "Thick Fog"
      },
      {
        "id": "w-heat",
        "pill": "Hot Calm"
      },
      {
        "id": "w-swell",
        "pill": "Huge Swell"
      },
      {
        "id": "w-star",
        "pill": "Starfall!"
      },
      {
        "id": "w-rainbow",
        "pill": "Sea Rainbow"
      },
      {
        "id": "d-barrel",
        "pill": "Drifting Keg"
      },
      {
        "id": "d-raft",
        "pill": "Chicken Raft"
      },
      {
        "id": "d-net",
        "pill": "Tangled Net"
      },
      {
        "id": "d-letter",
        "pill": "Bottle Note"
      },
      {
        "id": "d-crate",
        "pill": "Stray Crate"
      },
      {
        "id": "s-trader",
        "pill": "Thirsty Ship"
      },
      {
        "id": "s-ferry",
        "pill": "Lost Ferry"
      },
      {
        "id": "s-race",
        "pill": "Race Offer"
      },
      {
        "id": "s-peddler",
        "pill": "Sea Peddler"
      },
      {
        "id": "s-choir",
        "pill": "Choir Ship"
      },
      {
        "id": "d-keg",
        "pill": "Sealed Keg"
      },
      {
        "id": "d-chest",
        "pill": "Locked Chest"
      },
      {
        "id": "d-seal",
        "pill": "Tangled Seal"
      },
      {
        "id": "d-bottles",
        "pill": "Tied Bottles"
      },
      {
        "id": "s-dice",
        "pill": "Dice Wager"
      },
      {
        "id": "s-leak",
        "pill": "Leaky Ship"
      },
      {
        "id": "s-toll",
        "pill": "Sea Toll"
      },
      {
        "id": "s-wedding",
        "pill": "Ship Wedding"
      },
      {
        "id": "f-lantern",
        "pill": "Fog Lantern"
      },
      {
        "id": "f-whistle",
        "pill": "Three Blasts"
      },
      {
        "id": "f-bird",
        "pill": "White Bird"
      },
      {
        "id": "f-bubbles",
        "pill": "Bubble Trail"
      },
      {
        "id": "f-mountain",
        "pill": "Peak in Fog"
      },
      {
        "id": "f-milk",
        "pill": "Milky Fog"
      },
      {
        "id": "f-ice",
        "pill": "Iced Mirror"
      },
      {
        "id": "f-echo",
        "pill": "Odd Echo"
      },
      {
        "id": "f-glow",
        "pill": "Blue Glow"
      },
      {
        "id": "f-ghostnet",
        "pill": "Ghost Net"
      },
      {
        "id": "f-supper",
        "pill": "Warm Skiff"
      },
      {
        "id": "f-mirror",
        "pill": "Sea Mirror"
      },
      {
        "id": "f-jelly",
        "pill": "Glow Jellies"
      },
      {
        "id": "f-smuggler",
        "pill": "Smuggler"
      },
      {
        "id": "f-raider",
        "pill": "Hook Raiders"
      },
      {
        "id": "f-gunner",
        "pill": "Cannon Boat"
      },
      {
        "id": "f-ghost",
        "pill": "Ghost Ship"
      },
      {
        "id": "f-red",
        "pill": "Red Sails!"
      },
      {
        "id": "f-redwave",
        "pill": "Waving Pirate"
      },
      {
        "id": "f-redstew",
        "pill": "Pirate Cook"
      },
      {
        "id": "f-redrace",
        "pill": "Rookie Race"
      },
      {
        "id": "x-flock",
        "pill": "Arrow Flock"
      },
      {
        "id": "x-mapraft",
        "pill": "Chart Raft"
      },
      {
        "id": "x-twosun",
        "pill": "Twin Suns"
      },
      {
        "id": "x-song",
        "pill": "Whale Song"
      },
      {
        "id": "x-buoy",
        "pill": "Marked Buoy"
      },
      {
        "id": "x-sandbar",
        "pill": "Sandbar Feast"
      },
      {
        "id": "x-starfall",
        "pill": "Day Starfall"
      },
      {
        "id": "x-calm",
        "pill": "Glass Sea"
      },
      {
        "id": "x-wall",
        "pill": "Cloud Wall"
      },
      {
        "id": "x-crates",
        "pill": "Tied Crates"
      },
      {
        "id": "x-egg",
        "pill": "Giant Egg"
      },
      {
        "id": "x-fire",
        "pill": "Sea Bonfire"
      },
      {
        "id": "x-bottles",
        "pill": "Wind Jars"
      },
      {
        "id": "x-market",
        "pill": "Market Ship"
      },
      {
        "id": "x-sick",
        "pill": "Seasick Ship"
      },
      {
        "id": "x-patrol",
        "pill": "Patrol Boat"
      },
      {
        "id": "x-shell",
        "pill": "Shell Ship"
      },
      {
        "id": "x-twin",
        "pill": "Mirror Ship"
      },
      {
        "id": "x-land",
        "pill": "Charted Spot"
      },
      {
        "id": "o-starfall",
        "pill": "Fallen Star"
      },
      {
        "id": "o-twosuns",
        "pill": "Two Suns"
      },
      {
        "id": "o-paperboats",
        "pill": "Paper Boats"
      },
      {
        "id": "o-window",
        "pill": "Sea Window"
      },
      {
        "id": "o-uprain",
        "pill": "Upward Rain"
      },
      {
        "id": "o-napwind",
        "pill": "Napping Wind"
      },
      {
        "id": "o-clockbox",
        "pill": "Ticking Box"
      },
      {
        "id": "o-ladder",
        "pill": "Sky Ladder"
      },
      {
        "id": "o-mapmaker",
        "pill": "Map Boat"
      },
      {
        "id": "o-lampboat",
        "pill": "Keeper Skiff"
      },
      {
        "id": "o-land",
        "pill": "Blank Square"
      },
      {
        "id": "w-redfox",
        "pill": "Fox Flag!"
      },
      {
        "id": "w-redhook",
        "pill": "Hook Flag!"
      },
      {
        "id": "w-reddrum",
        "pill": "War Drums!"
      },
      {
        "id": "last-trade",
        "pill": "Market Day"
      },
      {
        "id": "last-promise",
        "pill": "Campfire"
      },
      {
        "id": "last-fleet",
        "pill": "Flagship Sighted",
        "shortPill": "Flagship!"
      },
      {
        "id": "last-chart",
        "pill": "Map's Edge"
      }
    ],
    "text": {
      "appName": "Workwind Voyage",
      "openVoyage": "Open Voyage",
      "openVoyageTab": "Open Voyage Tab",
      "untitled": "Untitled task",
      "label/somePort": "port",
      "label/fighting": "In Battle",
      "notice/confirm": "OK",
      "notice/partial": "Could not check some tasks.",
      "notice/prefsFailed": "Could not save Power Saver setting.",
      "notice/unavailable": "Could not open Voyage. Check the plugin and save folder in Orca.",
      "buttons/reopen": "Reopen",
      "problem/broken": "Could not read the saved voyage, so a new one started. The unreadable file was kept aside.",
      "problem/newer": "This voyage was saved in a newer version. Update the plugin to open it again. Your save file was left untouched.",
      "problem/unsaved": "Unable to save this voyage right now. Check your disk space and permissions.",
      "problem/retire": "Retirement paused because saving failed. Check disk space and permissions, then try again.",
      "problem/offline": "Server disconnected. Resumes automatically on reconnect.",
      "label/sailing": "To {port} · {minutes} min",
      "label/offPort": "Off {port}",
      "label/docked": "Docked · {port}",
      "label/arrived": "Reached {port}",
      "notice/waiting/more": "Awaiting reply · {title} +{count} more",
      "notice/waiting/only": "Awaiting reply · {title}",
      "notice/done/more": "Done · {title} +{count} more",
      "notice/done/only": "Done · {title}",
      "notice/asking/more": "Needs approval · {title} +{count} more",
      "notice/asking/only": "Needs approval · {title}",
      "notice/anonymous": "Task {id}"
    }
  },
  "zh-Hans": {
    "ports": [
      {
        "id": "salt",
        "name": "盐岛",
        "dim": "飘咸味处"
      },
      {
        "id": "glass",
        "name": "玻璃湾",
        "dim": "烧沙之处"
      },
      {
        "id": "rope",
        "name": "缆绳谷",
        "dim": "绳索成排处"
      },
      {
        "id": "tea",
        "name": "茶杯岛",
        "dim": "热气袅袅处"
      },
      {
        "id": "lamp",
        "name": "灯火港",
        "dim": "微光闪烁处"
      },
      {
        "id": "net",
        "name": "渔网峡",
        "dim": "晾网之处"
      },
      {
        "id": "dark",
        "name": "钟声港",
        "dim": "钟响之处"
      },
      {
        "id": "candle",
        "name": "烛火谷",
        "dim": "点烛洞窟"
      },
      {
        "id": "wreck",
        "name": "船顶港",
        "dim": "船底朝天处"
      },
      {
        "id": "diver",
        "name": "哨息湾",
        "dim": "潜水往来处"
      },
      {
        "id": "buoy",
        "name": "浮漂湾",
        "dim": "水上浮村"
      },
      {
        "id": "shine",
        "name": "镜崖",
        "dim": "照光绝壁"
      },
      {
        "id": "cloud",
        "name": "云篱",
        "dim": "养云的山"
      },
      {
        "id": "dune",
        "name": "星沙丘",
        "dim": "沙粒生辉处"
      },
      {
        "id": "tree",
        "name": "巨木港",
        "dim": "枝头村落"
      },
      {
        "id": "mill",
        "name": "风岭",
        "dim": "风车山坡"
      },
      {
        "id": "lock",
        "name": "水闸港",
        "dim": "层叠之海"
      },
      {
        "id": "flat",
        "name": "蓝天坪",
        "dim": "倒影浅滩"
      },
      {
        "id": "starnet",
        "name": "星网渡",
        "dim": "捞星水岸"
      },
      {
        "id": "dewfall",
        "name": "承露湾",
        "dim": "集露之处"
      },
      {
        "id": "dawnstep",
        "name": "破晓门槛",
        "dim": "最先迎晨的码头",
        "shortDim": "迎晨码头"
      }
    ],
    "events": [
      {
        "id": "h-smoke",
        "pill": "陌生烟雾"
      },
      {
        "id": "h-gulls",
        "pill": "盘旋鸥群"
      },
      {
        "id": "h-glint",
        "pill": "远处闪光"
      },
      {
        "id": "h-bell",
        "pill": "陌生钟声"
      },
      {
        "id": "h-current",
        "pill": "奇异水流"
      },
      {
        "id": "h-shadow",
        "pill": "水下黑影"
      },
      {
        "id": "h-map",
        "pill": "旧纸条"
      },
      {
        "id": "h-light",
        "pill": "闪烁光点"
      },
      {
        "id": "w-squall",
        "pill": "乌云压顶"
      },
      {
        "id": "w-fog",
        "pill": "弥天浓雾"
      },
      {
        "id": "w-heat",
        "pill": "无风烈日"
      },
      {
        "id": "w-swell",
        "pill": "如山涌浪"
      },
      {
        "id": "w-star",
        "pill": "流星雨来啦"
      },
      {
        "id": "w-rainbow",
        "pill": "海上彩虹"
      },
      {
        "id": "d-barrel",
        "pill": "漂流木桶"
      },
      {
        "id": "d-raft",
        "pill": "木筏上的鸡"
      },
      {
        "id": "d-net",
        "pill": "缠舵破网"
      },
      {
        "id": "d-letter",
        "pill": "漂流瓶信"
      },
      {
        "id": "d-crate",
        "pill": "漂流木箱"
      },
      {
        "id": "s-trader",
        "pill": "缺水商船"
      },
      {
        "id": "s-ferry",
        "pill": "迷航渡船"
      },
      {
        "id": "s-race",
        "pill": "海上竞速"
      },
      {
        "id": "s-peddler",
        "pill": "行脚货船"
      },
      {
        "id": "s-choir",
        "pill": "合唱之船"
      },
      {
        "id": "d-keg",
        "pill": "密封酒桶"
      },
      {
        "id": "d-chest",
        "pill": "上锁木箱"
      },
      {
        "id": "d-seal",
        "pill": "被困海豹"
      },
      {
        "id": "d-bottles",
        "pill": "成对玻璃瓶"
      },
      {
        "id": "s-dice",
        "pill": "骰子对赌"
      },
      {
        "id": "s-leak",
        "pill": "漏水商船"
      },
      {
        "id": "s-toll",
        "pill": "海上过路费"
      },
      {
        "id": "s-wedding",
        "pill": "船上婚礼"
      },
      {
        "id": "f-lantern",
        "pill": "雾中提灯"
      },
      {
        "id": "f-whistle",
        "pill": "三声汽笛"
      },
      {
        "id": "f-bird",
        "pill": "船头白鸟"
      },
      {
        "id": "f-bubbles",
        "pill": "水底气泡"
      },
      {
        "id": "f-mountain",
        "pill": "雾中山影"
      },
      {
        "id": "f-milk",
        "pill": "乳白浓雾"
      },
      {
        "id": "f-ice",
        "pill": "冰中明镜"
      },
      {
        "id": "f-echo",
        "pill": "走调回声"
      },
      {
        "id": "f-glow",
        "pill": "泛蓝光的海"
      },
      {
        "id": "f-ghostnet",
        "pill": "无主大网"
      },
      {
        "id": "f-supper",
        "pill": "冒热气的空舟"
      },
      {
        "id": "f-mirror",
        "pill": "海上大镜"
      },
      {
        "id": "f-jelly",
        "pill": "发光水母群"
      },
      {
        "id": "f-smuggler",
        "pill": "熄灯走私船"
      },
      {
        "id": "f-raider",
        "pill": "铁钩海盗"
      },
      {
        "id": "f-gunner",
        "pill": "爱炫炮的船"
      },
      {
        "id": "f-ghost",
        "pill": "半透幽灵船"
      },
      {
        "id": "f-red",
        "pill": "红帆来了！"
      },
      {
        "id": "f-redwave",
        "pill": "挥手的海盗"
      },
      {
        "id": "f-redstew",
        "pill": "红帆厨师"
      },
      {
        "id": "f-redrace",
        "pill": "新人的赌局"
      },
      {
        "id": "x-flock",
        "pill": "箭头鸟群"
      },
      {
        "id": "x-mapraft",
        "pill": "绘海图木筏"
      },
      {
        "id": "x-twosun",
        "pill": "海上双日"
      },
      {
        "id": "x-song",
        "pill": "巨鲸歌声"
      },
      {
        "id": "x-buoy",
        "pill": "涂鸦浮标"
      },
      {
        "id": "x-sandbar",
        "pill": "沙洲欢宴"
      },
      {
        "id": "x-starfall",
        "pill": "白昼星雨"
      },
      {
        "id": "x-calm",
        "pill": "镜面无风海"
      },
      {
        "id": "x-wall",
        "pill": "乌云高墙"
      },
      {
        "id": "x-crates",
        "pill": "成串漂箱"
      },
      {
        "id": "x-egg",
        "pill": "海上巨蛋"
      },
      {
        "id": "x-fire",
        "pill": "漂流篝火"
      },
      {
        "id": "x-bottles",
        "pill": "旋风玻璃瓶"
      },
      {
        "id": "x-market",
        "pill": "海上集市船"
      },
      {
        "id": "x-sick",
        "pill": "晕船之舟"
      },
      {
        "id": "x-patrol",
        "pill": "守灯巡逻船"
      },
      {
        "id": "x-shell",
        "pill": "拦路贝壳船"
      },
      {
        "id": "x-twin",
        "pill": "学人镜子船"
      },
      {
        "id": "x-land",
        "pill": "海图标记处"
      },
      {
        "id": "o-starfall",
        "pill": "星辰落海"
      },
      {
        "id": "o-twosuns",
        "pill": "双日同现"
      },
      {
        "id": "o-paperboats",
        "pill": "成队纸船"
      },
      {
        "id": "o-window",
        "pill": "海面孤窗"
      },
      {
        "id": "o-uprain",
        "pill": "倒飞之雨"
      },
      {
        "id": "o-napwind",
        "pill": "打盹的海风"
      },
      {
        "id": "o-clockbox",
        "pill": "滴答木箱"
      },
      {
        "id": "o-ladder",
        "pill": "通天绳梯"
      },
      {
        "id": "o-mapmaker",
        "pill": "画地图的船"
      },
      {
        "id": "o-lampboat",
        "pill": "守灯小帆船"
      },
      {
        "id": "o-land",
        "pill": "空白图格"
      },
      {
        "id": "w-redfox",
        "pill": "狐狸旗！"
      },
      {
        "id": "w-redhook",
        "pill": "铁钩旗！"
      },
      {
        "id": "w-reddrum",
        "pill": "鼓声响起！"
      },
      {
        "id": "last-trade",
        "pill": "海上大集"
      },
      {
        "id": "last-promise",
        "pill": "岸边篝火"
      },
      {
        "id": "last-fleet",
        "pill": "旗舰现身"
      },
      {
        "id": "last-chart",
        "pill": "地图尽头"
      }
    ],
    "text": {
      "appName": "工风远航",
      "openVoyage": "查看远航",
      "openVoyageTab": "打开远航标签页",
      "untitled": "未命名任务",
      "label/somePort": "港口",
      "label/fighting": "战斗中",
      "notice/confirm": "确认",
      "notice/partial": "部分任务未能确认状态。",
      "notice/prefsFailed": "未能保存节能设置。",
      "notice/unavailable": "无法打开远航面板，请在 Orca 中检查插件与存档目录。",
      "buttons/reopen": "重新打开",
      "problem/broken": "未能读取存档，已重新开始新航程。原文件未删除，已另行保留。",
      "problem/newer": "该航行记录由更高版本保存。更新插件后即可重新打开，文件保持原样。",
      "problem/unsaved": "当前航程未能保存，请检查磁盘空间与读写权限。",
      "problem/retire": "因未能保存，退隐已暂缓。请检查磁盘空间与权限后重试。",
      "problem/offline": "与服务器的连接已断开，重新连接后将自动继续。",
      "label/sailing": "距{port}还有{minutes}分钟",
      "label/offPort": "{port}外海",
      "label/docked": "{port}停泊中",
      "label/arrived": "抵达{port}",
      "notice/waiting/more": "待回复 · {title} 及另{count}项",
      "notice/waiting/only": "待回复 · {title}",
      "notice/done/more": "已完成 · {title} 及另{count}项",
      "notice/done/only": "已完成 · {title}",
      "notice/asking/more": "待审批 · {title} 及另{count}项",
      "notice/asking/only": "待审批 · {title}",
      "notice/anonymous": "任务 {id}"
    }
  },
  "zh-Hant": {
    "ports": [
      {
        "id": "salt",
        "name": "鹽島",
        "dim": "鹹味飄散處"
      },
      {
        "id": "glass",
        "name": "玻璃灣",
        "dim": "燒砂之處"
      },
      {
        "id": "rope",
        "name": "繩索谷",
        "dim": "長線成排處"
      },
      {
        "id": "tea",
        "name": "茶杯島",
        "dim": "冒著熱氣處"
      },
      {
        "id": "lamp",
        "name": "燈火港",
        "dim": "透出光亮處"
      },
      {
        "id": "net",
        "name": "漁網口",
        "dim": "晾滿大網處"
      },
      {
        "id": "dark",
        "name": "鐘聲港",
        "dim": "傳來鐘響處"
      },
      {
        "id": "candle",
        "name": "燭火谷",
        "dim": "點蠟的岩洞"
      },
      {
        "id": "wreck",
        "name": "船頂港",
        "dim": "倒扣舟底處"
      },
      {
        "id": "diver",
        "name": "哨息浦",
        "dim": "潛入水底處"
      },
      {
        "id": "buoy",
        "name": "浮標灣",
        "dim": "水上漂村"
      },
      {
        "id": "shine",
        "name": "鏡崖",
        "dim": "映光峭壁"
      },
      {
        "id": "cloud",
        "name": "雲欄",
        "dim": "養雲之山"
      },
      {
        "id": "dune",
        "name": "星丘",
        "dim": "砂礫閃亮處"
      },
      {
        "id": "tree",
        "name": "巨木港",
        "dim": "枝頭村落"
      },
      {
        "id": "mill",
        "name": "風嶺",
        "dim": "風車山丘"
      },
      {
        "id": "lock",
        "name": "水門港",
        "dim": "層疊之海"
      },
      {
        "id": "flat",
        "name": "天空坪",
        "dim": "水映雲天處"
      },
      {
        "id": "starnet",
        "name": "星網渡",
        "dim": "撈星渡口"
      },
      {
        "id": "dewfall",
        "name": "承露岸",
        "dim": "聚露之地"
      },
      {
        "id": "dawnstep",
        "name": "拂曉門",
        "dim": "一天最初的碼頭",
        "shortDim": "最初碼頭"
      }
    ],
    "events": [
      {
        "id": "h-smoke",
        "pill": "陌生煙柱"
      },
      {
        "id": "h-gulls",
        "pill": "海鷗群"
      },
      {
        "id": "h-glint",
        "pill": "海面閃光"
      },
      {
        "id": "h-bell",
        "pill": "陌生鐘聲"
      },
      {
        "id": "h-current",
        "pill": "奇怪水流"
      },
      {
        "id": "h-shadow",
        "pill": "水下黑影"
      },
      {
        "id": "h-map",
        "pill": "泛黃字條"
      },
      {
        "id": "h-light",
        "pill": "閃爍光點"
      },
      {
        "id": "w-squall",
        "pill": "烏雲逼近"
      },
      {
        "id": "w-fog",
        "pill": "濃霧瀰漫"
      },
      {
        "id": "w-heat",
        "pill": "無風烈日"
      },
      {
        "id": "w-swell",
        "pill": "如山巨浪"
      },
      {
        "id": "w-star",
        "pill": "流星雨！"
      },
      {
        "id": "w-rainbow",
        "pill": "海面彩虹"
      },
      {
        "id": "d-barrel",
        "pill": "漂流木桶"
      },
      {
        "id": "d-raft",
        "pill": "雞乘木筏"
      },
      {
        "id": "d-net",
        "pill": "糾纏漁網"
      },
      {
        "id": "d-letter",
        "pill": "漂流瓶信"
      },
      {
        "id": "d-crate",
        "pill": "漂來木箱"
      },
      {
        "id": "s-trader",
        "pill": "口渴商船"
      },
      {
        "id": "s-ferry",
        "pill": "迷路渡船"
      },
      {
        "id": "s-race",
        "pill": "競速挑戰"
      },
      {
        "id": "s-peddler",
        "pill": "行腳貨郎"
      },
      {
        "id": "s-choir",
        "pill": "合唱船隻"
      },
      {
        "id": "d-keg",
        "pill": "密封酒桶"
      },
      {
        "id": "d-chest",
        "pill": "上鎖木箱"
      },
      {
        "id": "d-seal",
        "pill": "受困海豹"
      },
      {
        "id": "d-bottles",
        "pill": "成對玻璃瓶"
      },
      {
        "id": "s-dice",
        "pill": "骰子賭局"
      },
      {
        "id": "s-leak",
        "pill": "漏水商船"
      },
      {
        "id": "s-toll",
        "pill": "海上過路費"
      },
      {
        "id": "s-wedding",
        "pill": "海上婚禮"
      },
      {
        "id": "f-lantern",
        "pill": "霧中提燈"
      },
      {
        "id": "f-whistle",
        "pill": "三聲汽笛"
      },
      {
        "id": "f-bird",
        "pill": "船頭白鳥"
      },
      {
        "id": "f-bubbles",
        "pill": "水底氣泡"
      },
      {
        "id": "f-mountain",
        "pill": "霧中山影"
      },
      {
        "id": "f-milk",
        "pill": "乳白濃霧"
      },
      {
        "id": "f-ice",
        "pill": "冰中鏡影"
      },
      {
        "id": "f-echo",
        "pill": "詭異回音"
      },
      {
        "id": "f-glow",
        "pill": "藍光海面"
      },
      {
        "id": "f-ghostnet",
        "pill": "無主漁網"
      },
      {
        "id": "f-supper",
        "pill": "冒熱氣空船"
      },
      {
        "id": "f-mirror",
        "pill": "水面巨鏡"
      },
      {
        "id": "f-jelly",
        "pill": "發光水母群"
      },
      {
        "id": "f-smuggler",
        "pill": "熄燈走私船"
      },
      {
        "id": "f-raider",
        "pill": "鐵鉤海盜"
      },
      {
        "id": "f-gunner",
        "pill": "炫砲狂船"
      },
      {
        "id": "f-ghost",
        "pill": "透明幽靈船"
      },
      {
        "id": "f-red",
        "pill": "紅帆現身！"
      },
      {
        "id": "f-redwave",
        "pill": "揮手的海盜"
      },
      {
        "id": "f-redstew",
        "pill": "紅帆廚師"
      },
      {
        "id": "f-redrace",
        "pill": "菜鳥的賭局"
      },
      {
        "id": "x-flock",
        "pill": "箭頭鳥群"
      },
      {
        "id": "x-mapraft",
        "pill": "繪圖木筏"
      },
      {
        "id": "x-twosun",
        "pill": "雙日海平線"
      },
      {
        "id": "x-song",
        "pill": "鯨魚歌聲"
      },
      {
        "id": "x-buoy",
        "pill": "塗鴉大浮標"
      },
      {
        "id": "x-sandbar",
        "pill": "沙洲派對"
      },
      {
        "id": "x-starfall",
        "pill": "白晝流星雨"
      },
      {
        "id": "x-calm",
        "pill": "鏡面靜海"
      },
      {
        "id": "x-wall",
        "pill": "高聳烏雲牆"
      },
      {
        "id": "x-crates",
        "pill": "成串漂流箱"
      },
      {
        "id": "x-egg",
        "pill": "海上巨蛋"
      },
      {
        "id": "x-fire",
        "pill": "漂流營火"
      },
      {
        "id": "x-bottles",
        "pill": "旋風漂流瓶"
      },
      {
        "id": "x-market",
        "pill": "流動市集船"
      },
      {
        "id": "x-sick",
        "pill": "暈船的船"
      },
      {
        "id": "x-patrol",
        "pill": "燈塔巡邏船"
      },
      {
        "id": "x-shell",
        "pill": "擋道硬殼船"
      },
      {
        "id": "x-twin",
        "pill": "學樣鏡子船"
      },
      {
        "id": "x-land",
        "pill": "海圖標記處"
      },
      {
        "id": "o-starfall",
        "pill": "星辰落海"
      },
      {
        "id": "o-twosuns",
        "pill": "雙日並懸"
      },
      {
        "id": "o-paperboats",
        "pill": "成隊紙船"
      },
      {
        "id": "o-window",
        "pill": "海上孤窗"
      },
      {
        "id": "o-uprain",
        "pill": "逆流之雨"
      },
      {
        "id": "o-napwind",
        "pill": "午睡之風"
      },
      {
        "id": "o-clockbox",
        "pill": "滴答木箱"
      },
      {
        "id": "o-ladder",
        "pill": "雲端繩梯"
      },
      {
        "id": "o-mapmaker",
        "pill": "繪圖大船"
      },
      {
        "id": "o-lampboat",
        "pill": "燈塔小帆船"
      },
      {
        "id": "o-land",
        "pill": "海圖空白格"
      },
      {
        "id": "w-redfox",
        "pill": "狐狸旗現身！"
      },
      {
        "id": "w-redhook",
        "pill": "鐵鉤旗現身！"
      },
      {
        "id": "w-reddrum",
        "pill": "鼓聲響起！"
      },
      {
        "id": "last-trade",
        "pill": "大市集開張"
      },
      {
        "id": "last-promise",
        "pill": "看見營火了"
      },
      {
        "id": "last-fleet",
        "pill": "旗艦現身"
      },
      {
        "id": "last-chart",
        "pill": "地圖盡頭"
      }
    ],
    "text": {
      "appName": "忙風遠航",
      "openVoyage": "查看航程",
      "openVoyageTab": "開啟航程分頁",
      "untitled": "未命名任務",
      "label/somePort": "港口",
      "label/fighting": "戰鬥中",
      "notice/confirm": "確認",
      "notice/partial": "部分任務無法確認。",
      "notice/prefsFailed": "無法儲存省電設定。",
      "notice/unavailable": "無法開啟航程。請在 Orca 確認外掛與存檔資料夾。",
      "buttons/reopen": "重新開啟",
      "problem/broken": "無法讀取先前的航程存檔，已重新開始。無法讀取的檔案未刪除，已另行留存。",
      "problem/newer": "這份航程是由較新版本儲存的。更新外掛後即可重新開啟，檔案並未更動。",
      "problem/unsaved": "目前無法儲存航程。請確認磁碟空間與權限。",
      "problem/retire": "因無法儲存而暫緩引退。請確認磁碟空間與權限後再試一次。",
      "problem/offline": "與伺服器斷線了。重新連線後會自動接續進度。",
      "label/sailing": "距{port} {minutes} 分鐘",
      "label/offPort": "{port}外海",
      "label/docked": "{port}停泊中",
      "label/arrived": "抵達{port}",
      "notice/waiting/more": "等待回覆 · {title} 及另 {count} 件",
      "notice/waiting/only": "等待回覆 · {title}",
      "notice/done/more": "已完成 · {title} 及另 {count} 件",
      "notice/done/only": "已完成 · {title}",
      "notice/asking/more": "待核准 · {title} 及另 {count} 件",
      "notice/asking/only": "待核准 · {title}",
      "notice/anonymous": "任務 {id}"
    }
  },
  "ja": {
    "ports": [
      {
        "id": "salt",
        "name": "塩の島",
        "dim": "塩の匂う場所",
        "shortDim": "塩の匂う地"
      },
      {
        "id": "glass",
        "name": "ガラス湾",
        "dim": "砂を焼く場所",
        "shortDim": "砂を焼く地"
      },
      {
        "id": "rope",
        "name": "縄の谷",
        "dim": "縄の並ぶ場所",
        "shortDim": "縄の並ぶ地"
      },
      {
        "id": "tea",
        "name": "茶碗島",
        "dim": "湯気の立つ場所",
        "shortDim": "湯気立つ地"
      },
      {
        "id": "lamp",
        "name": "灯火港",
        "dim": "灯りの見える場所",
        "shortDim": "灯の差す地"
      },
      {
        "id": "net",
        "name": "網の瀬戸",
        "dim": "網の干された場所",
        "shortDim": "網を干す地"
      },
      {
        "id": "dark",
        "name": "鐘の音港",
        "dim": "鐘の響く場所",
        "shortDim": "鐘の響く地"
      },
      {
        "id": "candle",
        "name": "蝋燭洞",
        "dim": "蝋燭の灯る洞窟",
        "shortDim": "蝋燭の洞窟"
      },
      {
        "id": "wreck",
        "name": "船屋根港",
        "dim": "逆さ船の場所",
        "shortDim": "逆さ船の地"
      },
      {
        "id": "diver",
        "name": "磯笛浦",
        "dim": "海に潜る場所",
        "shortDim": "海に潜る地"
      },
      {
        "id": "buoy",
        "name": "浮き湾",
        "dim": "ぷかぷか浮く町",
        "shortDim": "浮かぶ町"
      },
      {
        "id": "shine",
        "name": "鏡の崖",
        "dim": "光を映す崖"
      },
      {
        "id": "cloud",
        "name": "雲籠り",
        "dim": "雲を育てる山",
        "shortDim": "雲育つ山"
      },
      {
        "id": "dune",
        "name": "星の丘",
        "dim": "砂の光る場所",
        "shortDim": "砂の光る地"
      },
      {
        "id": "tree",
        "name": "大樹港",
        "dim": "枝の上の町"
      },
      {
        "id": "mill",
        "name": "風の峠",
        "dim": "風車の回る丘",
        "shortDim": "風車回る丘"
      },
      {
        "id": "lock",
        "name": "水門港",
        "dim": "段々の海"
      },
      {
        "id": "flat",
        "name": "空の庭",
        "dim": "空を映す海"
      },
      {
        "id": "starnet",
        "name": "星網の津",
        "dim": "星を掬う渡し",
        "shortDim": "星掬う渡し"
      },
      {
        "id": "dewfall",
        "name": "露受け",
        "dim": "露を集める場所",
        "shortDim": "露集めの地"
      },
      {
        "id": "dawnstep",
        "name": "暁の戸口",
        "dim": "朝一番の桟橋",
        "shortDim": "最初の桟橋"
      }
    ],
    "events": [
      {
        "id": "h-smoke",
        "pill": "見知らぬ煙"
      },
      {
        "id": "h-gulls",
        "pill": "カモメの群れ"
      },
      {
        "id": "h-glint",
        "pill": "きらめく光"
      },
      {
        "id": "h-bell",
        "pill": "見知らぬ鐘の音"
      },
      {
        "id": "h-current",
        "pill": "不思議な潮流"
      },
      {
        "id": "h-shadow",
        "pill": "水底の影"
      },
      {
        "id": "h-map",
        "pill": "古びたメモ"
      },
      {
        "id": "h-light",
        "pill": "点滅する光"
      },
      {
        "id": "w-squall",
        "pill": "黒雲が迫る"
      },
      {
        "id": "w-fog",
        "pill": "深い霧"
      },
      {
        "id": "w-heat",
        "pill": "無風の炎天"
      },
      {
        "id": "w-swell",
        "pill": "山のようなうねり",
        "shortPill": "山のうねり"
      },
      {
        "id": "w-star",
        "pill": "流れ星だ！"
      },
      {
        "id": "w-rainbow",
        "pill": "海の上の虹"
      },
      {
        "id": "d-barrel",
        "pill": "漂う樽"
      },
      {
        "id": "d-raft",
        "pill": "ニワトリのいかだ",
        "shortPill": "鶏のいかだ"
      },
      {
        "id": "d-net",
        "pill": "絡まった網"
      },
      {
        "id": "d-letter",
        "pill": "ガラス瓶の手紙"
      },
      {
        "id": "d-crate",
        "pill": "流れてきた木箱"
      },
      {
        "id": "s-trader",
        "pill": "喉の渇いた商船"
      },
      {
        "id": "s-ferry",
        "pill": "迷子の渡し舟"
      },
      {
        "id": "s-race",
        "pill": "競争の誘い"
      },
      {
        "id": "s-peddler",
        "pill": "さすらいの行商人",
        "shortPill": "旅の行商人"
      },
      {
        "id": "s-choir",
        "pill": "合唱する船"
      },
      {
        "id": "d-keg",
        "pill": "封じられた酒樽"
      },
      {
        "id": "d-chest",
        "pill": "鍵のかかった箱"
      },
      {
        "id": "d-seal",
        "pill": "絡まったオットセイ",
        "shortPill": "オットセイ"
      },
      {
        "id": "d-bottles",
        "pill": "結ばれたガラス瓶",
        "shortPill": "結ばれた瓶"
      },
      {
        "id": "s-dice",
        "pill": "サイコロ勝負"
      },
      {
        "id": "s-leak",
        "pill": "浸水した商船"
      },
      {
        "id": "s-toll",
        "pill": "海の通行料"
      },
      {
        "id": "s-wedding",
        "pill": "船上の婚礼"
      },
      {
        "id": "f-lantern",
        "pill": "霧の中の灯り"
      },
      {
        "id": "f-whistle",
        "pill": "三度響く汽笛"
      },
      {
        "id": "f-bird",
        "pill": "船首の白い鳥"
      },
      {
        "id": "f-bubbles",
        "pill": "水底の泡の筋"
      },
      {
        "id": "f-mountain",
        "pill": "霧に映る山影"
      },
      {
        "id": "f-milk",
        "pill": "乳白色の濃霧"
      },
      {
        "id": "f-ice",
        "pill": "氷の中の鏡"
      },
      {
        "id": "f-echo",
        "pill": "ちぐはぐなこだま",
        "shortPill": "妙なこだま"
      },
      {
        "id": "f-glow",
        "pill": "青く光る海面"
      },
      {
        "id": "f-ghostnet",
        "pill": "主のない網"
      },
      {
        "id": "f-supper",
        "pill": "湯気立つ無人の小舟",
        "shortPill": "湯気立つ小舟"
      },
      {
        "id": "f-mirror",
        "pill": "水に浮かぶ大鏡"
      },
      {
        "id": "f-jelly",
        "pill": "光るクラゲの群れ",
        "shortPill": "光るクラゲ"
      },
      {
        "id": "f-smuggler",
        "pill": "無灯火の密輸船"
      },
      {
        "id": "f-raider",
        "pill": "鉤爪の海賊"
      },
      {
        "id": "f-gunner",
        "pill": "大砲自慢の船"
      },
      {
        "id": "f-ghost",
        "pill": "透ける幽霊船"
      },
      {
        "id": "f-red",
        "pill": "赤い帆だ！"
      },
      {
        "id": "f-redwave",
        "pill": "手を振る海賊"
      },
      {
        "id": "f-redstew",
        "pill": "赤い帆の料理番"
      },
      {
        "id": "f-redrace",
        "pill": "新米たちの賭け"
      },
      {
        "id": "x-flock",
        "pill": "矢印の鳥の群れ"
      },
      {
        "id": "x-mapraft",
        "pill": "海図描きのいかだ",
        "shortPill": "海図のいかだ"
      },
      {
        "id": "x-twosun",
        "pill": "水平線の二つの太陽",
        "shortPill": "二つの太陽"
      },
      {
        "id": "x-song",
        "pill": "クジラの歌声"
      },
      {
        "id": "x-buoy",
        "pill": "落書きだらけのブイ",
        "shortPill": "落書きブイ"
      },
      {
        "id": "x-sandbar",
        "pill": "砂州の上の宴"
      },
      {
        "id": "x-starfall",
        "pill": "真昼の星しぐれ"
      },
      {
        "id": "x-calm",
        "pill": "ガラスのような海",
        "shortPill": "ガラスの海"
      },
      {
        "id": "x-wall",
        "pill": "黒雲のそびえる壁",
        "shortPill": "黒雲の壁"
      },
      {
        "id": "x-crates",
        "pill": "連なって浮く木箱",
        "shortPill": "連なる木箱"
      },
      {
        "id": "x-egg",
        "pill": "海に浮かぶ巨大な卵",
        "shortPill": "海の巨大な卵"
      },
      {
        "id": "x-fire",
        "pill": "漂う焚き火"
      },
      {
        "id": "x-bottles",
        "pill": "つむじ風の入った瓶",
        "shortPill": "つむじ風の瓶"
      },
      {
        "id": "x-market",
        "pill": "海上の市場船"
      },
      {
        "id": "x-sick",
        "pill": "船酔いの船"
      },
      {
        "id": "x-patrol",
        "pill": "灯台守の巡視船"
      },
      {
        "id": "x-shell",
        "pill": "道を塞ぐ貝殻船"
      },
      {
        "id": "x-twin",
        "pill": "真似する鏡の船"
      },
      {
        "id": "x-land",
        "pill": "海図に記した地点",
        "shortPill": "海図の地点"
      },
      {
        "id": "o-starfall",
        "pill": "星が落ちた"
      },
      {
        "id": "o-twosuns",
        "pill": "太陽が二つ"
      },
      {
        "id": "o-paperboats",
        "pill": "連なる折り紙舟"
      },
      {
        "id": "o-window",
        "pill": "海の上の窓"
      },
      {
        "id": "o-uprain",
        "pill": "逆さまに降る雨"
      },
      {
        "id": "o-napwind",
        "pill": "昼寝する風"
      },
      {
        "id": "o-clockbox",
        "pill": "チクタク鳴る箱"
      },
      {
        "id": "o-ladder",
        "pill": "空の縄ばしご"
      },
      {
        "id": "o-mapmaker",
        "pill": "地図を描く船"
      },
      {
        "id": "o-lampboat",
        "pill": "灯台守の帆船"
      },
      {
        "id": "o-land",
        "pill": "白地図のひとマス",
        "shortPill": "白地図のマス"
      },
      {
        "id": "w-redfox",
        "pill": "キツネの旗だ！"
      },
      {
        "id": "w-redhook",
        "pill": "鉤爪の旗だ！"
      },
      {
        "id": "w-reddrum",
        "pill": "太鼓の音が響く！",
        "shortPill": "響く太鼓！"
      },
      {
        "id": "last-trade",
        "pill": "大市が立った"
      },
      {
        "id": "last-promise",
        "pill": "焚き火が見える"
      },
      {
        "id": "last-fleet",
        "pill": "旗艦が現れた"
      },
      {
        "id": "last-chart",
        "pill": "地図の果て"
      }
    ],
    "text": {
      "appName": "仕事風の航海",
      "openVoyage": "航海を開く",
      "openVoyageTab": "航海タブを開く",
      "untitled": "名前のない作業",
      "label/somePort": "港",
      "label/fighting": "戦闘中",
      "notice/confirm": "確認",
      "notice/partial": "一部の作業を確認できませんでした。",
      "notice/prefsFailed": "省電力設定を保存できませんでした。",
      "notice/unavailable": "航海を開けませんでした。Orcaでプラグインと保存フォルダを確認してください。",
      "buttons/reopen": "開き直す",
      "problem/broken": "保存された航海を読み込めず、新しく始めました。読み込めなかったファイルは消さずに別で残しています。",
      "problem/newer": "より新しいバージョンで保存された航海です。プラグインを更新すると再び開けます。ファイルはそのまま残っています。",
      "problem/unsaved": "現在の航海を保存できていません。ディスク容量と権限を確認してください。",
      "problem/retire": "保存できなかったため引退を延期しました。ディスク容量と権限を確認してもう一度押してください。",
      "problem/offline": "サーバーとの接続が切れました。再接続すると自動で再開されます。",
      "label/sailing": "{port}まで{minutes}分",
      "label/offPort": "{port} 沖",
      "label/docked": "{port} 停泊中",
      "label/arrived": "{port}に到着",
      "notice/waiting/more": "応答待ち · {title} ほか{count}件",
      "notice/waiting/only": "応答待ち · {title}",
      "notice/done/more": "完了 · {title} ほか{count}件",
      "notice/done/only": "完了 · {title}",
      "notice/asking/more": "承認待ち · {title} ほか{count}件",
      "notice/asking/only": "承認待ち · {title}",
      "notice/anonymous": "作業 {id}"
    }
  }
};
