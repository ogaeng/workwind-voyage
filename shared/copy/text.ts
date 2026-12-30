import { groupNumber, type ReadText } from "./format";

function frameLabels(read: ReadText) {
  return {
    offPort: (port: string) => read("ui/label/offPort", { port }),
    somePort: read("ui/label/somePort"),
  };
}

export function createLabels(read: ReadText) {
  const { offPort, somePort } = frameLabels(read);
  return {
    sailing: (port: string, minutes: number) => read("ui/label/sailing", { port, minutes }),
    offPort,
    docked: (port: string) => read("ui/label/docked", { port }),
    somePort,
    arrived: (port: string) => read("ui/label/arrived", { port }),
    fighting: read("ui/label/fighting"),
  };
}

export function createNotice(read: ReadText) {
  return {
    anonymous: (id: string) => read("ui/notice/anonymous", { id }),
    waiting: (title: string, n: number) => n > 0
      ? read("ui/notice/waiting/more", { title, count: n })
      : read("ui/notice/waiting/only", { title }),
    confirm: read("ui/notice/confirm"),
    partial: read("ui/notice/partial"),
    prefsFailed: read("ui/notice/prefsFailed"),
    unavailable: read("ui/notice/unavailable"),
    done: (title: string, n: number) => n > 0
      ? read("ui/notice/done/more", { title, count: n })
      : read("ui/notice/done/only", { title }),
    asking: (title: string, n: number) => n > 0
      ? read("ui/notice/asking/more", { title, count: n })
      : read("ui/notice/asking/only", { title }),
  };
}

export type GainKind = "money" | "goods" | "rumor" | "clue";
const GAIN_TEXT = { money: "gold", goods: "goods", rumor: "rumor", clue: "clue" } as const satisfies Record<GainKind, string>;
export type Text = ReturnType<typeof createText>;

export function createText(read: ReadText) {
  const gold = (n: number): string => read("ui/money", { amount: groupNumber(n) });
  const credit = (won: number): string => read("ui/credit", { won: gold(won) });
  const supplyCount = (n: number): string => n === 0 ? "" : read(`ui/supplyCount/${n}`);
  const T = {
    list: (items: readonly string[]) => items.join(read("ui/list/separator")),
    appName: read("ui/appName"),
    untitled: read("ui/untitled"),
    label: frameLabels(read),
    tag: {
      longer: (minutes: number) => read("ui/tag/longer", { minutes }),
      supply: (n: number) => read("ui/tag/supply", { n }),
      money: gold,
      hurt: read("ui/tag/hurt"),
      lose: read("ui/tag/lose"),
      gold: read("ui/tag/gold"),
      goods: read("ui/tag/goods"),
      rumor: read("ui/tag/rumor"),
      clue: read("ui/tag/clue"),
      look: read("ui/tag/look"),
      fight: read("ui/tag/fight"),
      /** 치를 것이 모자라 못 고르는 선택에 붙는다. */
      lack: { supply: read("ui/tag/lack/supply"), money: read("ui/tag/lack/money") },
      odds: (what: "find" | readonly GainKind[], high: boolean): string => what === "find"
        ? high ? read("ui/tag/odds/findHigh") : read("ui/tag/odds/findLow")
        : read(high ? "ui/tag/odds/gainHigh" : "ui/tag/odds/gainLow", { gains: what.map((kind) => T.tag[GAIN_TEXT[kind]]).join(read("ui/tag/gainSeparator")) }),
    },
    notice: createNotice(read),
    buttons: {
      records: read("ui/buttons/records"), goto: read("ui/buttons/goto"), chart: read("ui/buttons/chart"), log: read("ui/buttons/log"), hold: read("ui/buttons/hold"),
      saver: read("ui/buttons/saver"), saverOn: read("ui/buttons/saverOn"), saverOff: read("ui/buttons/saverOff") },
    /** 맡은 의뢰를 적는 말. 일지, 부두, 출항, 바다, 해도가 함께 쓴다. */
    jobs: {
      onEnter: (brief: string) => read("ui/jobs/onEnter", { brief }),
      progress: (good: string, have: number, count: number) => read("ui/jobs/progress", { good, have, count }),
      reward: (brief: string, won: number) => read("ui/jobs/reward", { brief, won: gold(won) }),
      brief: (first: string, remaining: number) => remaining > 0 ? read("ui/jobs/brief/more", { first, remaining }) : first,
      state: { hand: read("ui/jobs/state/hand"), ready: read("ui/jobs/state/ready"), gather: read("ui/jobs/state/gather"), carry: read("ui/jobs/state/carry"), hunt: read("ui/jobs/state/hunt") },
      carry: read("ui/jobs/carry"),
      ride: read("ui/jobs/ride"),
      hunt: (foe: string) => read("ui/jobs/hunt", { foe }),
      give: (good: string, n: number) => read("ui/jobs/give", { good, n }),
      short: (good: string, n: number) => read("ui/jobs/short", { good, n }),
      foe: read("ui/jobs/foe"),
      endHand: (port: string) => read("ui/jobs/endHand", { port }),
      endCarry: (port: string) => read("ui/jobs/endCarry", { port }),
      endHunt: (port: string) => read("ui/jobs/endHunt", { port }),
      /** 들렀던 항구에는 파는 값만 남아 있어, 사는 값이 아니라 시세라고 한다. */
      low: (port: string) => read("ui/jobs/low", { port }),
      lowNone: read("ui/jobs/lowNone"),
      either: read("ui/jobs/either"),
      none: read("ui/jobs/none"),
      recent: read("ui/jobs/recent"),
      recentNone: read("ui/jobs/recentNone"),
      from: (port: string) => read("ui/jobs/from", { port }),
      toMap: read("ui/jobs/toMap"),
      errands: (n: number) => read("ui/jobs/errands", { n }),
      /** 출항: 그 항구에서 의뢰에 쓸 것을 구해 볼 만하다. */
      getAt: (good: string) => read("ui/jobs/getAt", { good }),
      alert: read("ui/jobs/alert"),
    },
    /** 내 배 화면. 창고 칸의 글은 hold에 있다. */
    ship: {
      title: read("ui/ship/title"),
      tabs: { hold: read("ui/ship/tabs/hold"), crew: read("ui/ship/tabs/crew"), ship: read("ui/ship/tabs/ship") },
      tabsName: read("ui/ship/tabsName"),
      crewNone: read("ui/ship/crewNone"),
      crewLater: read("ui/ship/crewLater"),
      crewLow: read("ui/ship/crewLow"),
      tales: (n: number, max: number) => read("ui/ship/tales", { n, max }),
      /** 약속을 좇을 때 내려 있는 선원들. */
      ashore: read("ui/ship/ashore"),
      kind: read("ui/ship/kind"),
      /** 처음 배. 갑판장의 첫말(LINES.first)과 같은 이름이다. */
      first: read("ui/ship/first"),
      dye: read("ui/ship/dye"),
      note: read("ui/ship/note"),
      alert: { hull: read("ui/ship/alert/hull"), crew: read("ui/ship/alert/crew") },
    },
    /** 내 배의 창고 칸. */
    hold: {
      room: (used: number, max: number, free: number) => free === 0
        ? read("ui/hold/room/full", { max, used })
        : read("ui/hold/room/free", { max, used, free }),
      goods: read("ui/hold/goods"),
      none: read("ui/hold/none"),
      jobs: read("ui/hold/jobs"),
      errand: read("ui/hold/errand"),
      to: (port: string) => read("ui/hold/to", { port }),
      cells: (n: number) => read("ui/hold/cells", { n }),
      unknown: read("ui/hold/unknown"),
    },
    problem: {
      broken: read("ui/problem/broken"),
      newer: read("ui/problem/newer"),
      unsaved: read("ui/problem/unsaved"),
      retire: read("ui/problem/retire"),
      offline: read("ui/problem/offline"),
    },
    /** 항구 화면. */
    port: {
      owned: (count: number) => read("ui/port/owned", { count }),
      quantity: (good: string, count: number) => read("ui/port/quantity", { good, count }),
      fittedPart: (name: string) => read("ui/port/fittedPart", { name }),
      receipt: (summary: string, won: number) => read("ui/port/receipt", { summary, won: gold(won) }),
      tradeLabel: (what: string, label: string, price: string) => price === ""
        ? read("ui/port/tradeLabel/unpriced", { what, label })
        : read("ui/port/tradeLabel/priced", { what, label, price }),
      tabsName: read("ui/port/tabsName"),
      tabs: { market: read("ui/port/tabs/market"), pub: read("ui/port/tabs/pub"), pier: read("ui/port/tabs/pier"), yard: read("ui/port/tabs/yard"), depart: read("ui/port/tabs/depart") },
      hold: read("ui/port/hold"),
      of: (n: number, max: number) => read("ui/port/of", { n, max }),
      bosun: read("ui/port/bosun"),
      special: read("ui/port/special"),
      want: read("ui/port/want"),
      /** 내가 많이 사고팔아 값이 움직인 물건의 이름표. */
      dear: read("ui/port/dear"),
      cheap: read("ui/port/cheap"),
      buy: read("ui/port/buy"),
      sell: read("ui/port/sell"),
      won: gold,
      /** 팔고 받은 돈. 판 줄 위에 잠깐 떠오른다. */
      got: credit,
      lastOne: (won: number) => read("ui/port/lastOne", { won: gold(won) }),
      gainCount: (n: number) => read("ui/port/gainCount", { n }),
      // port가 null이면 의뢰에 쓸 것까지 함께 센 개수다.
      warnSome: (n: number, port: string | null) => port === null
        ? read("ui/port/warnSome/combined", { n })
        : read("ui/port/warnSome/at", { port, n }),
      warnAll: (port: string) => read("ui/port/warnAll", { port }),
      warnNeed: (n: number) => read("ui/port/warnNeed", { n }),
      warnSell: read("ui/port/warnSell"),
      pieces: (n: number) => read("ui/port/pieces", { n }),
      all: (n: number) => read("ui/port/all", { n }),
      /** 첫 항해에 짚어 주는 장사. */
      lead: (good: string, port: string) => read("ui/port/lead", { good, port }),
      /** 권한 물건을 산 뒤. */
      leadGo: (good: string, port: string) => read("ui/port/leadGo", { good, port }),
      leadNone: read("ui/port/leadNone"),
      /** 다른 항구에서 본 값으로 셈한 형편. */
      deal: {
        unknown: read("ui/port/deal/unknown"),
        gain: (port: string, won: number) => read("ui/port/deal/gain", { port, won: gold(won) }),
        here: read("ui/port/deal/here"),
        there: (port: string) => read("ui/port/deal/there", { port }),
        loss: read("ui/port/deal/loss"),
      },
      /** 다른 항구에서 본 파는 값. trips는 몇 번 전 항해인지. */
      seenAt: (port: string, won: number, trips: number) => trips <= 1
        ? read("ui/port/seenAt/last", { port, won: gold(won) })
        : read("ui/port/seenAt/older", { port, won: gold(won), trips }),
      supply: read("ui/port/supply"),
      supplyNote: read("ui/port/supplyNote"),
      /** 안개 해역으로 갈 수 있는 항구에서. 태운 선원에 따라 덜 들기도 한다. */
      supplyFog: (fog: number): string => fog > 1 ? read("ui/port/supplyFog/extra", { fog: supplyCount(fog) }, { fog }) : T.port.supplyNote,
      supplyFar: (fog: number, far: number) => fog > 1
        ? read("ui/port/supplyFar/fog", { fog: supplyCount(fog), far: supplyCount(far) }, { fog, far })
        : read("ui/port/supplyFar/only", { far: supplyCount(far) }, { far }),
      full: read("ui/port/full"),
      /** 보급품을 다섯 항해 몫 넘게 실었을 때 보급품 줄의 설명 대신. 더 사지 않게 하고, 남는 것은 아래 단추로 되판다. */
      supplyMany: (n: number) => read("ui/port/supplyMany", { n }),
      /** 남는 보급품을 되파는 단추. 세 항해 몫은 남긴다. */
      supplySell: (n: number) => read("ui/port/supplySell", { n }),
      supplyKeep: read("ui/port/supplyKeep"),
      /** 창고가 찼는데 보급품이 세 항해 몫보다 많을 때. 보급품도 한 칸에 하나라는 것을 알린다. */
      fullSupply: (n: number) => read("ui/port/fullSupply", { n }),
      poor: read("ui/port/poor"),
      hear: read("ui/port/hear"),
      heard: read("ui/port/heard"),
      rumor: (port: string, good: string, up: boolean) => up
        ? read("ui/port/rumor/up", { port, good })
        : read("ui/port/rumor/down", { port, good }),
      rumorLeft: (n: number) => read("ui/port/rumorLeft", { n }),
      offers: read("ui/port/offers"),
      mine: read("ui/port/mine"),
      accept: read("ui/port/accept"),
      abandon: read("ui/port/abandon"),
      abandonSure: read("ui/port/abandonSure"),
      hand: read("ui/port/hand"),
      errand: read("ui/port/errand"),
      errandNote: (port: string) => read("ui/port/errandNote", { port }),
      need: (n: number, have: number) => have >= n
        ? read("ui/port/need/ready", { n })
        : read("ui/port/need/short", { n, have, missing: n - have }),
      keep: (n: number) => read("ui/port/keep", { n }),
      keepAll: read("ui/port/keepAll"),
      jobsFull: read("ui/port/jobsFull"),
      oneHunt: read("ui/port/oneHunt"),
      noRoom: (cells: number) => read("ui/port/noRoom", { cells }),
      carry: (port: string, cells: number) => read("ui/port/carry", { port, cells }),
      fetchJob: (port: string, good: string, count: number) => read("ui/port/fetchJob", { good, count, port }),
      /** 현상금: 가는 길에 마주칠 상대와 센 정도. */
      hunt: (port: string, foe: string) => read("ui/port/hunt", { port, foe }),
      huntFoe: (hull: number, crew: number) => read("ui/port/huntFoe", { hull, crew }),
      near: read("ui/port/near"),
      far: read("ui/port/far"),
      pay: (won: number) => read("ui/port/pay", { won: gold(won) }),
      giftMoney: (won: number) => read("ui/port/giftMoney", { won: gold(won) }),
      giftGoods: (good: string, n: number) => read("ui/port/giftGoods", { good, n }),
      giftPart: (name: string) => read("ui/port/giftPart", { name }),
      giftClue: read("ui/port/giftClue"),
      bond: ["", read("ui/port/bond/1"), read("ui/port/bond/2")],
      /** 다음 단계까지. 점수는 들르면 1, 의뢰를 마치면 2가 쌓인다(RULES.bond). */
      bondLeft: (next: string, n: number, visit: number, job: number) => read("ui/port/bondLeft", { next, n, visit, job }),
      bondAgain: read("ui/port/bondAgain"),
      bondHint: read("ui/port/bondHint"),
      paidHead: read("ui/port/paidHead"),
      paid: (won: number) => read("ui/port/paid", { won: gold(won) }),
      bounty: (won: number) => read("ui/port/bounty", { won: gold(won) }),
      giftClueGot: (tale: string) => read("ui/port/giftClueGot", { tale }),
      giftGot: (won: number | null, good: string, n: number, of: number): string =>
        won !== null ? read("ui/port/giftGot/money", { won: gold(won) })
          : n === 0 ? read("ui/port/giftGot/none")
          : n < of ? read("ui/port/giftGot/partial", { good, n })
          : T.port.giftGoods(good, n),
      hullName: read("ui/port/hullName"),
      hull: (n: number, max: number) => read("ui/port/hull", { n, max }),
      repair: read("ui/port/repair"),
      repairPart: read("ui/port/repairPart"),
      repairHalf: read("ui/port/repairHalf"),
      fixed: read("ui/port/fixed"),
      fitted: read("ui/port/fitted"),
      fit: read("ui/port/fit"),
      cells: (n: number) => n > 0
        ? read("ui/port/cells/plus", { n })
        : read("ui/port/cells/nonPositive", { n }),
      speed: (percent: number) => percent > 0
        ? read("ui/port/speed/plus", { percent })
        : read("ui/port/speed/nonPositive", { percent }),
      guard: read("ui/port/guard"),
      guard2: read("ui/port/guard2"),
      /** 포의 쓸모. what은 T.fight.move의 이름. */
      shot: (what: string, n: number) => read("ui/port/shot", { what, n }),
      shotFar: (n: number) => read("ui/port/shotFar", { n }),
      noTrait: read("ui/port/noTrait"),
      noFit: read("ui/port/noFit"),
      upgrade: read("ui/port/upgrade"),
      goalLeft: (won: number) => read("ui/port/goalLeft", { won: gold(won) }),
      /** 배의 종류. */
      kinds: read("ui/port/kinds"),
      change: read("ui/port/change"),
      ours: (name: string) => read("ui/port/ours", { name }),
      kindShop: (n: number) => read("ui/port/kindShop", { n }),
      /** 돛 물감. */
      dye: {
        title: read("ui/port/dye/title"), buy: read("ui/port/dye/buy"), wear: read("ui/port/dye/wear"), bare: read("ui/port/dye/bare"), plain: read("ui/port/dye/plain"), on: read("ui/port/dye/on"),
        ours: (name: string) => read("ui/port/dye/ours", { name }),
        shop: (name: string) => read("ui/port/dye/shop", { name }),
      },
      /** 조선소의 네 자리. */
      slot: { sail: read("ui/port/slot/sail"), hold: read("ui/port/slot/hold"), plate: read("ui/port/slot/plate"), gun: read("ui/port/slot/gun") },
      slotShop: (n: number) => read("ui/port/slotShop", { n }),
      unfold: read("ui/port/unfold"),
      fold: read("ui/port/fold"),
      noSupply: read("ui/port/noSupply"),
      supplyOff: (off: number, find: number) => read("ui/port/supplyOff", { off, find }),
      /** 지도 밖의 항구에서 사지 않는 짐을 부두에 둔다. */
      drop: {
        title: read("ui/port/drop/title"),
        go: read("ui/port/drop/go"),
        sure: (good: string, n: number) => read("ui/port/drop/sure", { good, n }),
        job: read("ui/port/drop/job"),
        yes: read("ui/port/drop/yes"),
        no: read("ui/port/drop/no"),
        changed: read("ui/port/drop/changed"),
      },
      /** 넷째 꿈의 마지막 항해에 모자란 만큼. */
      lackSupply: (n: number) => read("ui/port/lackSupply", { n }),
      /** 선원이 타고 있을 때. */
      noSupplyCrew: read("ui/port/noSupplyCrew"),
      wornHull: read("ui/port/wornHull"),
      /** 갈 곳마다 붙는 귀띔. */
      hint: {
        cargo: (good: string, n: number, won: number) => read("ui/port/hint/cargo", { good, n, won: gold(won) }),
        rumor: (good: string, up: boolean) => up
        ? read("ui/port/hint/rumor/up", { good })
        : read("ui/port/hint/rumor/down", { good }),
        lead: (good: string) => read("ui/port/hint/lead", { good }),
        fresh: read("ui/port/hint/fresh"),
        grow: (step: number) => read("ui/port/hint/grow", { step }),
        mate: (name: string, n: number, max: number) => read("ui/port/hint/mate", { name, n, max }),
        wanted: read("ui/port/hint/wanted"),
        red: read("ui/port/hint/red"),
        ship4: read("ui/port/hint/ship4"),
        off: read("ui/port/hint/off"),
        gate: { fog: read("ui/port/hint/gate/fog"), far: read("ui/port/hint/gate/far") },
      },
      fanfare: (n: number) => read("ui/port/fanfare", { n }),
      /** 주점의 선원. */
      crew: {
        morale: (current: number, max: number) => read("ui/port/crew/morale", { current, max }),
        guest: read("ui/port/crew/guest"),
        ours: (n: number) => read("ui/port/crew/ours", { n }),
        hire: read("ui/port/crew/hire"),
        swap: read("ui/port/crew/swap"),
        out: (name: string) => read("ui/port/crew/out", { name }),
        kept: (n: number) => read("ui/port/crew/kept", { n }),
        treat: read("ui/port/crew/treat"),
        sail: read("ui/port/crew/sail"),
        fight: read("ui/port/crew/fight"),
        down: read("ui/port/crew/down"),
      },
      /** 항구의 주인과 세력. */
      owner: read("ui/port/owner"),
      likes: (who: string) => read("ui/port/likes", { who }),
      dislikes: (who: string) => read("ui/port/dislikes", { who }),
      /** 큰 배를 산 축하. */
      newShip: read("ui/port/newShip"),
      openChart: read("ui/port/openChart"),
      openFar: read("ui/port/openFar"),
      /** 안개 항구의 조선소에서. */
      upgradeFar: read("ui/port/upgradeFar"),
      /** 먼 바다의 조선소에서. 옛 해도 조각이 셋이어야 한다. */
      upgradeOff: read("ui/port/upgradeOff"),
      upgradeOffNeed: (n: number, max: number) => read("ui/port/upgradeOffNeed", { n, max }),
      openOff: read("ui/port/openOff"),
      /** 숨은 섬 이야기. */
      clue: { title: read("ui/port/clue/title"), ask: read("ui/port/clue/ask"), got: read("ui/port/clue/got"), map: read("ui/port/clue/map") },
      /** 선원의 사연. */
      tale: { hear: read("ui/port/tale/hear"), early: read("ui/port/tale/early"), grown: (what: string) => read("ui/port/tale/grown", { what }) },
      /** 항구 투자. */
      invest: {
        title: read("ui/port/invest/title"),
        step: (n: number) => read("ui/port/invest/step", { n }),
        go: read("ui/port/invest/go"),
        /** 다음 단계에서 늘어나는 것. */
        next: [read("ui/port/invest/next/0"), read("ui/port/invest/next/1")],
        nextShare: (won: number) => read("ui/port/invest/nextShare", { won: gold(won) }),
        share: (won: number) => read("ui/port/invest/share", { won: gold(won) }),
        cheer: read("ui/port/invest/cheer"),
      },
      useSupply: (n: number) => read("ui/port/useSupply", { n }),
      minutes: (n: number) => read("ui/port/minutes", { n }),
      tailwind: (n: number) => n > 0 ? read("ui/port/tailwind/minutes", { n }) : read("ui/port/tailwind/immediate"),
      tailNote: read("ui/port/tailNote"),
    },
    /** 다음 목표. 조선소와 일지에 나온다. */
    goal: {
      title: read("ui/goal/title"),
      ship: read("ui/goal/ship"),
      find: (n: number) => read("ui/goal/find", { n }),
      fog: read("ui/goal/fog"),
      big: read("ui/goal/big"),
      bigNote: read("ui/goal/bigNote"),
      isles: (n: number, max: number) => read("ui/goal/isles", { n, max }),
      bond: (n: number, max: number) => read("ui/goal/bond", { n, max }),
      bondLeft: (ports: string) => read("ui/goal/bondLeft", { ports }),
      shards: (n: number, max: number) => read("ui/goal/shards", { n, max }),
      ship4: (won: string) => read("ui/goal/ship4", { won }),
      ship4Note: read("ui/goal/ship4Note"),
      off: (n: number, max: number) => read("ui/goal/off", { n, max }),
      toName: read("ui/goal/toName"),
      /** 꿈의 다음 걸음. 셋째는 마지막 항해다. */
      dream: {
        trade: { name: read("ui/goal/dream/trade/name"), steps: [read("ui/goal/dream/trade/steps/0"), read("ui/goal/dream/trade/steps/1"), read("ui/goal/dream/trade/steps/2")] },
        promise: { name: read("ui/goal/dream/promise/name"), steps: [read("ui/goal/dream/promise/steps/0"), read("ui/goal/dream/promise/steps/1"), read("ui/goal/dream/promise/steps/2")] },
        fleet: { name: read("ui/goal/dream/fleet/name"), steps: [read("ui/goal/dream/fleet/steps/0"), read("ui/goal/dream/fleet/steps/1"), read("ui/goal/dream/fleet/steps/2")] },
        chart: { name: read("ui/goal/dream/chart/name"), steps: [read("ui/goal/dream/chart/steps/0"), read("ui/goal/dream/chart/steps/1"), read("ui/goal/dream/chart/steps/2")] },
      },
    },
    /** 바다 화면. */
    sea: {
      bound: (port: string) => read("ui/sea/bound", { port }),
      enter: read("ui/sea/enter"),
      passing: read("ui/sea/passing"),
      /** 섬 찾기의 사건은 고르지 않으면 한 바퀴 돈 것이 된다. */
      passLand: read("ui/sea/passLand"),
      /** 앞의 일과 찍은 자리가 모두 남았을 때. 앞의 일은 지나치고 찍은 자리의 결과를 보인다. */
      passBoth: read("ui/sea/passBoth"),
      short: read("ui/sea/short"),
      tailwind: (n: number) => read("ui/sea/tailwind", { n }),
      calm: read("ui/sea/calm"),
      cargo: read("ui/sea/cargo"),
      /** 실제로 얻고 잃은 것. */
      got: {
        money: credit,
        paid: (n: number) => read("ui/sea/got/paid", { won: gold(n) }),
        goods: (good: string, n: number) => read("ui/sea/got/goods", { good, n }),
        some: (good: string, n: number) => read("ui/sea/got/some", { good, n }),
        none: read("ui/sea/got/none"),
        heard: (port: string, good: string, up: boolean) => up
        ? read("ui/sea/got/heard/up", { port, good })
        : read("ui/sea/got/heard/down", { port, good }),
        rumor: read("ui/sea/got/rumor"),
        hurt: (n: number) => read("ui/sea/got/hurt", { n }),
        /** 1만 남은 선체는 더 깎이지 않는다. */
        worn: read("ui/sea/got/worn"),
        lost: (n: number) => read("ui/sea/got/lost", { n }),
        lostNone: read("ui/sea/got/lostNone"),
        /** 숨은 섬 이야기. step은 그 섬의 몇째 이야기인지. */
        clue: (tale: string, step: number) => read("ui/sea/got/clue", { step, tale }),
        clueWhere: read("ui/sea/got/clueWhere"),
        clueKnown: read("ui/sea/got/clueKnown"),
        findKnown: read("ui/sea/got/findKnown"),
      },
      /** 숨은 섬을 찾으러 나선 길. */
      seeking: read("ui/sea/seeking"),
      crossed: read("ui/sea/crossed"),
      crossedAround: read("ui/sea/crossedAround"),
      crossedNear: read("ui/sea/crossedNear"),
      /** 선원에게 맡기는 선택의 작은 글. */
      byMate: (role: string, name: string) => read("ui/sea/byMate", { role, name }),
      /** 다시 만난 사건에서 지난번에 고른 선택의 작은 글. */
      was: read("ui/sea/was"),
      part: (name: string) => read("ui/sea/part", { name }),
      found: read("ui/sea/found"),
      foundCount: (n: number, max: number) => read("ui/sea/foundCount", { n, max }),
      fogTitle: read("ui/sea/fogTitle"),
      fogTitleBack: read("ui/sea/fogTitleBack"),
      fogGo: read("ui/sea/fogGo"),
      farTitle: read("ui/sea/farTitle"),
      farGo: read("ui/sea/farGo"),
      offTitle: read("ui/sea/offTitle"),
      offGo: read("ui/sea/offGo"),
    },
    /** 전투 화면. */
    fight: {
      damage: (side: string, n: number) => read("ui/fight/damage", { side, n }),
      repair: (side: string, n: number) => read("ui/fight/repair", { side, n }),
      loss: (n: number) => read("ui/fight/loss", { n }),
      gain: (n: number) => read("ui/fight/gain", { n }),
      conditions: (range: string, wind: string) => read("ui/fight/conditions", { range, wind }),
      skill: (name: string, move: string) => read("ui/fight/skill", { name, move }),
      skillLabel: (name: string, move: string) => read("ui/fight/skillLabel", { name, move }),
      stunned: (side: string) => read("ui/fight/stunned", { side }),
      move: { iron: read("ui/fight/move/iron"), chain: read("ui/fight/move/chain"), grape: read("ui/fight/move/grape"), close: read("ui/fight/move/close"), open: read("ui/fight/move/open"), dodge: read("ui/fight/move/dodge"), mend: read("ui/fight/move/mend"), board: read("ui/fight/move/board"),
        tack: read("ui/fight/move/tack"), slip: read("ui/fight/move/slip"), aim: read("ui/fight/move/aim"), salvo: read("ui/fight/move/salvo"), soup: read("ui/fight/move/soup"), stitch: read("ui/fight/move/stitch"), bribe: read("ui/fight/move/bribe"), haul: read("ui/fight/move/haul") },
      foeMove: { iron: read("ui/fight/foeMove/iron"), chain: read("ui/fight/foeMove/chain"), grape: read("ui/fight/foeMove/grape"), close: read("ui/fight/foeMove/close"), open: read("ui/fight/foeMove/open"), mend: read("ui/fight/foeMove/mend"), board: read("ui/fight/foeMove/board"), heavy: read("ui/fight/foeMove/heavy"), brace: read("ui/fight/foeMove/brace") },
      side: { hull: read("ui/fight/side/hull"), sail: read("ui/fight/side/sail"), crew: read("ui/fight/side/crew") },
      us: read("ui/fight/us"),
      turn: (n: number, max: number) => read("ui/fight/turn", { n, max }),
      range: [read("ui/fight/range/0"), read("ui/fight/range/1"), read("ui/fight/range/2")],
      wind: { us: read("ui/fight/wind/us"), them: read("ui/fight/wind/them"), none: read("ui/fight/wind/none") },
      next: (move: string) => read("ui/fight/next", { move }),
      did: (mine: string, theirs: string) => read("ui/fight/did", { mine, theirs }),
      foe: read("ui/fight/foe"),
      we: read("ui/fight/we"),
      safe: read("ui/fight/safe"),
      /** 선원의 재주. */
      aids: read("ui/fight/aids"),
      use: read("ui/fight/use"),
      stun: read("ui/fight/stun"),
      windUs: read("ui/fight/windUs"),
      windNone: read("ui/fight/windNone"),
      moreLoot: read("ui/fight/moreLoot"),
      nearer: read("ui/fight/nearer"),
      farther: read("ui/fight/farther"),
      mends: (n: number) => read("ui/fight/mends", { n }),
      mendNone: read("ui/fight/mendNone"),
      again: { half: read("ui/fight/again/half"), dodge: read("ui/fight/again/dodge"), board: read("ui/fight/again/board") },
      /** 못 하는 까닭. */
      why: { near: read("ui/fight/why/near"), far: read("ui/fight/why/far"), nearest: read("ui/fight/why/nearest"), farthest: read("ui/fight/why/farthest"), sail: read("ui/fight/why/sail"), mends: read("ui/fight/why/mends") },
      mate: read("ui/fight/mate"),
      mateNote: read("ui/fight/mateNote"), mateBare: read("ui/fight/mateBare"),
      end: { win: read("ui/fight/end/win"), lose: read("ui/fight/end/lose"), part: read("ui/fight/end/part") },
      go: read("ui/fight/go"),
    },
    chart: {
      exitLabel: (port: string, destination: string): string => read("ui/chart/exitLabel", { from: T.chart.exitFrom(port), destination }),
      title: read("ui/chart/title"),
      here: read("ui/chart/here"),
      going: read("ui/chart/going"),
      region: { near: read("ui/chart/region/near"), fog: read("ui/chart/region/fog"), far: read("ui/chart/region/far"), off: read("ui/chart/region/off") },
      regionsName: read("ui/chart/regionsName"),
      /** 다른 해역으로 이어지는 뱃길 끝의 단추. */
      exit: { near: read("ui/chart/exit/near"), fog: read("ui/chart/exit/fog"), far: read("ui/chart/exit/far"), off: read("ui/chart/exit/off") },
      /** 화면을 읽는 기기에만 들린다. */
      exitFrom: (port: string) => read("ui/chart/exitFrom", { port }),
      pick: read("ui/chart/pick"),
      seen: (trips: number) => trips <= 0 ? read("ui/chart/seen/current")
        : trips === 1 ? read("ui/chart/seen/last")
        : read("ui/chart/seen/older", { trips }),
      unseen: read("ui/chart/unseen"),
      noMemo: read("ui/chart/noMemo"),
      back: read("ui/chart/back"),
      jobs: (n: number) => read("ui/chart/jobs", { n }),
      depart: read("ui/chart/depart"),
      /** 고른 항구에 대해 아는 것. */
      owner: read("ui/chart/owner"),
      bond: read("ui/chart/bond"),
      bondNone: read("ui/chart/bondNone"),
      invest: read("ui/chart/invest"),
      rumor: (good: string, up: boolean) => up
        ? read("ui/chart/rumor/up", { good })
        : read("ui/chart/rumor/down", { good }),
      /** 먼 바다의 해도는 두 장이다. */
      modesName: read("ui/chart/modesName"),
      ways: read("ui/chart/ways"),
      isles: read("ui/chart/isles"),
    },
    /** 숨은 섬을 찾는 해도. */
    isles: {
      cellLabel: (x: number, y: number, detail: string) => read("ui/isles/cellLabel", { x, y, detail }),
      map: read("ui/isles/map"),
      heard: read("ui/isles/heard"),
      none: read("ui/isles/none"),
      left: (n: number) => read("ui/isles/left", { n }),
      found: (n: number, max: number) => read("ui/isles/found", { n, max }),
      side: { ne: read("ui/isles/side/ne"), nw: read("ui/isles/side/nw"), se: read("ui/isles/side/se"), sw: read("ui/isles/side/sw") },
      dir: (port: string, side: string) => read("ui/isles/dir", { port, side }),
      dist: (port: string, band: 0 | 1 | 2) => read(`ui/isles/dist/${band}`, { port }),
      mark: { birds: read("ui/isles/mark/birds"), whirl: read("ui/isles/mark/whirl"), reef: read("ui/isles/mark/reef"), weed: read("ui/isles/mark/weed"), mist: read("ui/isles/mark/mist") },
      near: (mark: string) => read("ui/isles/near", { mark }),
      bare: read("ui/isles/bare"),
      fit: (n: number) => read("ui/isles/fit", { n }),
      match: (tale: string) => read("ui/isles/match", { tale }),
      steps: (n: number) => read("ui/isles/steps", { n }),
      go: read("ui/isles/go"),
      back: read("ui/isles/back"),
      notHere: read("ui/isles/notHere"),
      tried: read("ui/isles/tried"),
      isle: (name: string) => read("ui/isles/isle", { name }),
      seeking: read("ui/isles/seeking"),
    },
    /** 지도 밖의 해도. */
    offmap: {
      namesFound: (count: number) => read("ui/offmap/namesFound", { count }),
      modesName: read("ui/offmap/modesName"),
      find: read("ui/offmap/find"),
      map: read("ui/offmap/map"),
      /** 배를 사기 전의 잠긴 장. */
      shards: (n: number, max: number) => read("ui/offmap/shards", { n, max }),
      enough: (max: number) => read("ui/offmap/enough", { max }),
      way: { isle: read("ui/offmap/way/isle"), isle2: read("ui/offmap/way/isle2"), fog: read("ui/offmap/way/fog"), kin: read("ui/offmap/way/kin") },
      got: read("ui/offmap/got"),
      ship: (won: string) => read("ui/offmap/ship", { won }),
      where: read("ui/offmap/where"),
      /** 고른 칸. */
      blank: read("ui/offmap/blank"),
      lit: read("ui/offmap/lit"),
      star: read("ui/offmap/star"),
      kept: read("ui/offmap/kept"),
      go: read("ui/offmap/go"),
      notHere: read("ui/offmap/notHere"),
      /** 찾은 것 없이 빈칸을 다녀왔을 때. */
      drew: read("ui/offmap/drew"),
      glow: (side: string) => read("ui/offmap/glow", { side }),
      ends: read("ui/offmap/ends"),
      noName: read("ui/offmap/noName"),
      mine: read("ui/offmap/mine"),
      by: (captain: string) => read("ui/offmap/by", { captain }),
      looks: (name: string) => read("ui/offmap/looks", { name }),
    },
    /** 찾은 곳에 이름 짓기. */
    naming: {
      ask: read("ui/naming/ask"),
      askLast: read("ui/naming/askLast"),
      again: read("ui/naming/again"),
      write: read("ui/naming/write"),
      pickOne: read("ui/naming/pickOne"),
      put: read("ui/naming/put"),
      later: read("ui/naming/later"),
      keep: read("ui/naming/keep"),
      fresh: read("ui/naming/fresh"),
      fix: read("ui/naming/fix"),
      /** 고치던 것을 그만두기. */
      stop: read("ui/naming/stop"),
      /** 발견 화면에서 이름 짓기를 여는 단추. */
      open: read("ui/naming/open"),
      hint: read("ui/naming/hint"),
      taken: read("ui/naming/taken"),
      bad: read("ui/naming/bad"),
      failed: read("ui/naming/failed"),
      done: (name: string) => read("ui/naming/done", { name }),
      left: (n: number) => read("ui/naming/left", { n }),
      full: read("ui/naming/full"),
      /** 뒤에 고칠 수 있는 곳. */
      note: read("ui/naming/note"),
    },
    log: {
      voyageTitle: (title: string, n: number) => read("ui/log/voyageTitle", { title, n }),
      dreamDone: (name: string) => read("ui/log/dreamDone", { name }),
      count: (title: string, n: number, max: number) => read("ui/log/count", { title, n, max }),
      title: read("ui/log/title"),
      codex: read("ui/log/codex"),
      codexFog: read("ui/log/codexFog"),
      codexFar: read("ui/log/codexFar"),
      codexOff: read("ui/log/codexOff"),
      unfound: read("ui/log/unfound"),
      codexHint: read("ui/log/codexHint"),
      empty: read("ui/log/empty"),
      nth: (n: number) => read("ui/log/nth", { n }),
      voyage: (from: string, to: string) => read("ui/log/voyage", { from, to }),
      found: (name: string) => read("ui/log/found", { name }),
      job: (port: string) => read("ui/log/job", { port }),
      errand: (port: string) => read("ui/log/errand", { port }),
      part: (name: string) => read("ui/log/part", { name }),
      grade: read("ui/log/grade"),
      grade3: read("ui/log/grade3"),
      grade4: read("ui/log/grade4"),
      ship: (name: string) => read("ui/log/ship", { name }),
      dye: (name: string) => read("ui/log/dye", { name }),
      factions: read("ui/log/factions"),
      crew: (name: string) => read("ui/log/crew", { name }),
      rep: (faction: string, to: string) => read("ui/log/rep", { faction, to }),
      fog: read("ui/log/fog"),
      far: read("ui/log/far"),
      off: read("ui/log/off"),
      shard: (n: number) => read("ui/log/shard", { n }),
      explore: (port: string) => read("ui/log/explore", { port }),
      exploreOff: (port: string) => read("ui/log/exploreOff", { port }),
      named: (name: string) => read("ui/log/named", { name }),
      lastIsle: read("ui/log/lastIsle"),
      invest: (port: string, step: number) => read("ui/log/invest", { port, step }),
      tale: (name: string, title: string) => read("ui/log/tale", { name, title }),
      fight: (foe: string, end: string) => read("ui/log/fight", { foe, end }),
      fightEnd: { win: read("ui/log/fightEnd/win"), lose: read("ui/log/fightEnd/lose"), part: read("ui/log/fightEnd/part") },
      more: read("ui/log/more"),
      tabs: { jobs: read("ui/log/tabs/jobs"), found: read("ui/log/tabs/found"), past: read("ui/log/tabs/past"), captain: read("ui/log/tabs/captain") },
      tabsName: read("ui/log/tabsName"),
      guide: read("ui/log/guide"),
    },
    /** 일지의 선장 칸. */
    captain: {
      first: read("ui/captain/first"),
      nth: (n: number) => read("ui/captain/nth", { n }),
      noDream: read("ui/captain/noDream"),
      /** 안개 해역의 항구에 들어가기 전. */
      noAsk: read("ui/captain/noAsk"),
      choose: read("ui/captain/choose"),
      change: read("ui/captain/change"),
      changeNote: read("ui/captain/changeNote"),
      changed: read("ui/captain/changed"),
      atPort: read("ui/captain/atPort"),
      retire: read("ui/captain/retire"),
      retireNote: read("ui/captain/retireNote"),
      step: (n: number, max: number) => read("ui/captain/step", { n, max }),
      met: read("ui/captain/met"),
      done: read("ui/captain/done"),
      sailed: (n: number, max: number) => read("ui/captain/sailed", { n, max }),
      /** 상단의 꿈 둘째 걸음: 해역과 그 해역에서 가장 키운 항구. */
      best: (won: string) => read("ui/captain/best", { won }),
      built: (region: string, port: string | null, step: number) => port === null ? region
        : step >= 3 ? read("ui/captain/built/max", { region, port })
        : read("ui/captain/built/progress", { region, port, step }),
      waits: (port: string) => read("ui/captain/waits", { port }),
      unmet: read("ui/captain/unmet"),
      lost: read("ui/captain/lost"),
      past: read("ui/captain/past"),
      dreams: (n: number, max: number) => read("ui/captain/dreams", { n, max }),
      row: (dream: string, arrivals: number) => read("ui/captain/row", { dream, arrivals }),
    },
    /** 꿈 고르기. */
    dream: {
      swapHunt: (): string => read("ui/dream/swapHunt", { swap: T.dream.swap, hunt: T.dream.hunt }),
      title: read("ui/dream/title"),
      pick: read("ui/dream/pick"),
      later: read("ui/dream/later"),
      now: read("ui/dream/now"),
      last: (name: string) => read("ui/dream/last", { name }),
      swap: read("ui/dream/swap"),
      /** 붉은 돛 꿈을 버리면 맡은 수배가 떨어진다. */
      hunt: read("ui/dream/hunt"),
      name: read("ui/dream/name"),
      again: read("ui/dream/again"),
      write: read("ui/dream/write"),
      writeHint: read("ui/dream/writeHint"),
    },
    /** 마지막 항해. */
    last: {
      requirement: (label: string, n: number, max: number, money: boolean) => max === 1 ? label
        : money ? read("ui/last/requirement/money", { label, current: gold(n), total: gold(max) }) : read("ui/last/requirement/count", { label, n, max }),
      title: read("ui/last/title"),
      log: (name: string) => read("ui/last/log", { name }),
      logLost: read("ui/last/logLost"),
      step: (dream: string, step: number) => read("ui/last/step", { dream, step }),
      need: {
        near: read("ui/last/need/near"), fog: read("ui/last/need/fog"), far: read("ui/last/need/far"), money: read("ui/last/need/money"),
        mates: read("ui/last/need/mates"), mood: read("ui/last/need/mood"), wax: read("ui/last/need/wax"), pearl: read("ui/last/need/pearl"), bell: read("ui/last/need/bell"), mirror: read("ui/last/need/mirror"),
        hull: read("ui/last/need/hull"), gun: read("ui/last/need/gun"), plate: read("ui/last/need/plate"), port: read("ui/last/need/port"),
        supply: read("ui/last/need/supply"), offPort: read("ui/last/need/offPort"),
      },
      ready: read("ui/last/ready"),
      pays: (what: string) => read("ui/last/pays", { what }),
      /** 구해 오기 의뢰에 쓸 물건이 함께 빠질 때. */
      jobGoods: (good: string) => read("ui/last/jobGoods", { good }),
      /** 넷째 꿈의 마지막 항해에 실을 보급품의 칸이 모자랄 때. 비울 방법마다 다르다. */
      cells: (n: number) => read("ui/last/cells", { n }),
      byWay: { sell: read("ui/last/byWay/sell"), drop: read("ui/last/byWay/drop"), job: read("ui/last/byWay/job") },
      room: read("ui/last/room"),
      /** 기함에게 가기 전에, 가진 더 센 포를 달지 않았을 때. 두 포의 이름이 모두 받침 없이 끝난다. */
      betterGun: (gun: string) => read("ui/last/betterGun", { gun }),
      missing: (n: number) => read("ui/last/missing", { n }),
      seenAt: (good: string, port: string) => read("ui/last/seenAt", { good, port }),
      keepForLast: (n: number) => read("ui/last/keepForLast", { n }),
      go: read("ui/last/go"),
      sure: read("ui/last/sure"),
      back: read("ui/last/back"),
      enter: read("ui/last/enter"),
      next: read("ui/last/next"),
    },
    /** 은퇴. */
    retire: {
      page: (page: number, title: string) => read("ui/retire/page", { page, title }),
      money: (won: number) => read("ui/retire/money", { won: gold(won) }),
      steps: [read("ui/retire/steps/0"), read("ui/retire/steps/1"), read("ui/retire/steps/2"), read("ui/retire/steps/3")],
      next: read("ui/retire/next"),
      prev: read("ui/retire/prev"),
      quit: read("ui/retire/quit"),
      close: read("ui/retire/close"),
      heirNote: read("ui/retire/heirNote"),
      alone: read("ui/retire/alone"),
      aloneNote: read("ui/retire/aloneNote"),
      noCrew: read("ui/retire/noCrew"),
      tales: (n: number, max: number) => read("ui/retire/tales", { n, max }),
      nameNote: read("ui/retire/nameNote"),
      keep: read("ui/retire/keep"),
      leave: read("ui/retire/leave"),
      bosun: read("ui/retire/bosun"),
      codex: (n: number) => read("ui/retire/codex", { n }),
      names: (names: string) => read("ui/retire/names", { names }),
      allTales: read("ui/retire/allTales"),
      stories: read("ui/retire/stories"),
      ship: read("ui/retire/ship"),
      goods: read("ui/retire/goods"),
      ties: read("ui/retire/ties"),
      noBack: read("ui/retire/noBack"),
      go: read("ui/retire/go"),
      going: read("ui/retire/going"),
      stale: read("ui/retire/stale"),
      heirLeft: read("ui/retire/heirLeft"),
    },
  } as const;
  return T;
}
