// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { briefRows, type BriefRow } from "../../scripts/i18n/brief";
import { preview } from "../../scripts/i18n/preview";
import type { TranslationSet } from "../../scripts/i18n/translations";
import type { Value } from "../../shared/copy/patterns";
import { CATALOG } from "../../shared/content";
import { T } from "../../shared/text";
import { language } from "../../shared/generated/language";

class PreviewWindow extends EventTarget {
  location: { hash: string };
  constructor(public innerWidth: number, public innerHeight: number, public devicePixelRatio: number, hash = "") {
    super();
    this.location = { hash };
  }
}

function load(html: string, width = 393, height = 800, dpr = 1, viewport = new PreviewWindow(width, height, dpr)): Document {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const script = doc.querySelector("script:not([type])")!;
  new Function("document", "window", script.textContent!)(doc, viewport);
  return doc;
}

const rows = briefRows();
const node = (doc: Document, selector: string) => {
  const el = doc.querySelector(selector);
  expect(el, selector).not.toBeNull();
  return el!;
};
const name = (doc: Document, selector: string) => node(doc, selector).getAttribute("aria-label");
const text = (doc: Document, selector: string) => node(doc, selector).textContent;
const fixture = (allRows: readonly BriefRow[], overrides: [string, Value][], short: [string, string][] = []): TranslationSet => ({
  values: new Map<string, Value>([...allRows.map(({ key, ko }): [string, Value] => [key, ko]), ...overrides]),
  short: new Map(short), places: [], glossary: new Map(),
});

describe("격리 화면 견본", () => {
  it("ja 시범에서 빠진 지구본 제목은 배포 문구를 쓰고 전체 견본은 본문에 있는 제목만 쓴다", () => {
    const key = "ui/language/title", globe = "#first [data-act=language]";
    const pilot = load(preview("ja", rows, "pilot", fixture(rows.filter(({ pilot }) => pilot), [])));
    expect(pilot.documentElement.lang).toBe("ja");
    expect(name(pilot, globe)).toBe(language.ja.title);
    expect(text(pilot, '#naming [data-place="rapids"] button')).not.toMatch(/\s/);

    const full = fixture(rows, [[key, "◇1"]]);
    expect(name(load(preview("ja", rows, "all", full)), globe)).toBe("◇1");
    full.values.delete(key);
    expect(() => preview("ja", rows, "all", full)).toThrow(/ja: Missing preview copy ui\/language\/title/);
  });

  it("소금 거래와 보급품의 실제 가격을 한 번씩 읽고, 0개 배지는 소금에서만 숨긴다", () => {
    const doc = load(preview("ko", rows, "pilot"));
    expect(doc.documentElement.lang).toBe("ko");
    expect(name(doc, '#market [data-good="salt"] > .buy')).toBe("소금 구매 12G");
    expect(name(doc, '#market [data-good="salt"] > .sell')).toBe("소금 판매 11G");
    expect(name(doc, '#market [data-good="salt"] [data-count="max"]')).toBe("소금 전부 4개 52G");
    expect(name(doc, '#market [data-good="salt"] [data-count="5"]')).toBe("소금 5개");
    expect(node(doc, '#market [data-good="salt"] [data-count="5"]').hasAttribute("disabled")).toBe(true);
    expect(text(doc, '#market [data-good="salt"] .count[hidden]')).toBe("0개 있음");
    expect(text(doc, '#market [data-row="supply"] .count:not([hidden])')).toBe("2개 있음");
    expect(text(doc, '#market-warning [data-row="supply"] .count:not([hidden])')).toBe("0개 있음");
    expect(text(doc, '#market-warning [data-good="salt"] .count[hidden]')).toBe("0개 있음");
    expect(name(doc, '#market [data-row="supply"] button:nth-of-type(1)')).toBe("보급품 1개 5G");
    expect(name(doc, '#market [data-row="supply"] button:nth-of-type(2)')).toBe("보급품 5개 25G");
  });

  it("미방문 알약과 사이드바 및 해도에서 실명을 사용하지 않는다", () => {
    const doc = load(preview("ko", rows, "pilot"));
    const hide = node(doc, "#unvisited");
    expect(text(doc, "#unvisited [data-sidebar]")).toBe("짠내 나는 곳 앞바다");
    expect(text(doc, "#unvisited [data-pill]")).toBe("항구 도착");
    expect(name(doc, "#unvisited [data-pill]")).toBe("항구 도착");
    expect(hide.outerHTML).not.toContain("소금섬");
    expect(name(doc, "#chart [data-port=dark]")).toBe(CATALOG.ports.find(({ id }) => id === "dark")!.dim);
    expect(node(doc, "#chart [data-exit=pair] .from").tagName).toBe("SMALL");
    expect(text(doc, "#chart [data-exit=single]")).toBe(T.chart.exit.fog);
  });

  it("수량 변형과 읽기용 조각의 순서를 번역값으로 결정하고 생략한 키를 한국어로 채우지 않는다", () => {
    const allRows = rows;
    const data = fixture(allRows, [
      ["ui/port/need/short", [["n", "have"], ["① {missing}/{have}/{n}", "② {missing}/{have}/{n}", "③ {missing}/{have}/{n}", "④ {missing}/{have}/{n}"]]],
      ["ui/port/owned", "있음 {count}개"],
      ["ui/chart/exitLabel", "{destination} / {from}"],
      ["ports/dark/dim", "아주 긴 항구 읽기 이름"],
      ["ui/port/tabs/market", "시범 밖 문구"],
      ["story/0/2", [["elapsed"], ["① {port} / {elapsed}", "② {port} / {elapsed}"]]],
    ], [["ports/dark/dim", "별칭"], ["ui/chart/exit/fog", "안개"]]);
    const doc = load(preview("en", allRows, "pilot", data));
    expect(doc.documentElement.lang).toBe("en");
    expect(text(doc, "#market [data-good=salt] .need")).toBe("④ 3/0/3");
    expect(Array.from(doc.querySelectorAll("#job .need"), (el) => el.textContent)).toEqual(["② 1/0/1", "③ 2/1/3"]);
    expect(text(doc, "#market [data-row=supply] .count > span")).toBe("2");
    expect(text(doc, "#market [data-row=supply] .count")).toBe("있음 2개");
    expect(text(doc, "#chart [data-port=dark]")).toBe("별칭");
    expect(name(doc, "#chart [data-port=dark]")).toBe("아주 긴 항구 읽기 이름");
    const pair = node(doc, "#chart [data-exit=pair]");
    expect(pair.firstChild?.textContent).toBe("안개");
    expect(pair.getAttribute("aria-label")).toContain("안개 해역으로 / ");
    expect(text(doc, "#chart [data-exit=single]")).toBe("안개");
    expect(name(doc, "#chart [data-exit=single]")).toBe("안개 해역으로 / 종소리항에서 ");
    expect(doc.querySelector(".tabs")).toBeNull();
    expect(doc.body.textContent).not.toContain("시범 밖 문구");
    expect(text(doc, '#story [data-copy="story/0/2"]')).toBe("② 소금섬 / 2일");
  });

  it("읽기 이름과 본문에 글 자료를 그대로 넣고 문서 구조로 해석하지 않는다", () => {
    const allRows = rows, unsafe = '"<&<b></script>';
    const data = fixture(allRows, [["good/salt/name", unsafe], ["ui/notice/waiting/only", "대기 {title}"]]);
    const doc = load(preview("zh-Hant", allRows, "pilot", data));
    expect(name(doc, "#market [data-good=salt] .buy")).toBe(`${unsafe} 구매 12G`);
    expect(node(doc, "#market [data-good=salt] .name").childElementCount).toBe(0);
    expect(text(doc, "#market [data-good=salt] .name")).toBe(unsafe);
    const notice = node(doc, "#notices [data-notice=waiting] span");
    expect(notice.childElementCount).toBe(0);
    expect(notice.textContent).toContain("{n}$&<b></script>");
    expect(notice.getAttribute("title")).toBe(notice.textContent);
    expect(text(doc, "#notices [data-host=orca][data-notice=waiting] span")).toBe("대기 작업 123456");
    expect(doc.querySelector("#notices [data-host=orca][data-notice=waiting] button")).toBeNull();
    expect(text(doc, "#notices [data-host=orca][data-notice=done] button")).toBe(T.notice.confirm);
    expect(doc.querySelectorAll("script")).toHaveLength(2);
    expect(doc.querySelector("[src], [href], form, [onclick]")).toBeNull();
    expect(doc.querySelectorAll("button:not([aria-disabled=true])")).toHaveLength(0);
  });

  it("지나치기만 끝으로 옮기고 탐사와 결말의 원래 결과 번호는 바꾸지 않는다", () => {
    const doc = load(preview("ko", rows, "pilot"));
    expect(Array.from(doc.querySelectorAll("#event [data-choice]"), (el) => el.getAttribute("data-choice"))).toEqual(["0", "2", "1"]);
    expect(doc.querySelector("#fleet [data-result]")).toBeNull();
    for (const key of ["x-land/choices/2/outcomes/3", "o-land/choices/0/outcomes/0"]) {
      const scene = node(doc, `#exploration [data-result="${key}"] .say span`);
      expect(scene.textContent).toBe(rows.find((row) => row.key === `events/${key}/text`)!.ko);
    }
    expect(Array.from(doc.querySelectorAll("#ending [data-result]"), (el) => el.getAttribute("data-result"))).toEqual([
      "last-chart/0/0", "last-chart/1/0", "last-chart/2/0",
    ]);
  });

  it("두 탐사판의 견본은 끝자리까지 좌표를 읽고 조작 가능한 게임으로 보이지 않는다", () => {
    for (const scope of ["pilot", "all"] as const) {
      const doc = load(preview("ko", rows, scope));
      for (const [map, label] of [["data-isles", T.isles.map], ["data-offmap", T.offmap.map]] as const) {
        const selector = `#exploration [${map}] .map-scroll`;
        const board = node(doc, `${selector} > .chart.grid`);
        const cells = [...board.querySelectorAll("button")];
        expect(cells.map((cell) => cell.dataset.cell)).toEqual(Array.from({ length: 48 }, (_, i) => `${i % 8},${Math.floor(i / 8)}`));
        expect(cells.every((cell) => cell.getAttribute("aria-disabled") === "true")).toBe(true);
        expect(cells[47].getAttribute("aria-label")).toMatch(scope === "all" ? /^가로 8, 세로 6/ : /^(8, 6|가로 8, 세로 6)/);
        if (scope === "all") expect(name(doc, selector)).toBe(label);
      }
    }
  });

  it("전투 예측의 가시 부호와 읽기 값은 중복되지 않으며 시범에는 실제로 번역된 기본 행동만 있다", () => {
    const doc = load(preview("ko", rows, "pilot"));
    const one = node(doc, "#fight .moves [data-move=iron]");
    const visible = Array.from(one.querySelectorAll(".mark > span"));
    expect(visible.map((el) => [el.textContent, el.getAttribute("aria-hidden")])).toEqual([["−2", "true"], ["−2", "true"]]);
    expect(Array.from(one.querySelectorAll(".mark > .sr"), (el) => el.textContent)).toEqual(["선체 −2", "선체 −2"]);
    expect(text(doc, "#fight [data-preview-repair] .sr")).toBe(T.fight.repair(T.fight.side.hull, 3));
    expect(name(doc, "#fight [data-aid=slip]")).toBe(T.fight.skillLabel("너울", T.fight.move.slip));
    expect(Array.from(doc.querySelectorAll("#fight .moves .act"))).toHaveLength(1);
  });

  it("제품의 세로형 너비와 넓은 창의 그림·글 칸을 적용한다", () => {
    const html = preview("ko", rows, "pilot");
    for (const [w, h, dpr, expected] of [
      [265, 800, 1, ["false", "270px", "270px", "0px"]],
      [393, 800, 1, ["false", "360px", "360px", "0px"]],
      [393, 800, 2, ["false", "360px", "360px", "0px"]],
      [580, 360, 1, ["true", "580px", "240px", "340px"]],
      [740, 400, 1, ["true", "740px", "360px", "380px"]],
    ] as const) {
      const app = node(load(html, w, h, dpr), "#app") as HTMLElement;
      expect([app.dataset.wide, ...["--w", "--pic", "--side"].map((key) => app.style.getPropertyValue(key))]).toEqual(expected);
    }
  });

  it("그림 칸에 절전·내 배 약칭과 지구본을 두며 전투와 전체 화면에서도 지구본은 남는다", () => {
    const data = fixture(rows, [
      ["ui/buttons/saver", "Power Saver"], ["ui/buttons/hold", "My Ship"], ["ui/language/title", "Select language"],
    ], [["ui/buttons/saver", "Saver"], ["ui/buttons/hold", "Ship"]]);
    const doc = load(preview("en", rows, "all", data), 580, 360, 1, new PreviewWindow(580, 360, 1, "#market"));
    const tools = "#market .picture-tools > .picture-actions";
    expect([...node(doc, tools).querySelectorAll("button")].map(btn => btn.dataset.act ?? btn.dataset.open)).toEqual(["language", "saver", "chart", "log", "hold"]);
    for (const [sel, full, brief] of [["[data-act=saver]", "Power Saver", "Saver"], ["[data-open=hold]", "My Ship", "Ship"]]) {
      const btn = `${tools} ${sel}`;
      expect(name(doc, btn)).toBe(full);
      expect(text(doc, `${btn} .tool-short`)).toBe(brief);
      expect(node(doc, `${btn} .tool-short`).getAttribute("aria-hidden")).toBe("true");
    }
    for (const id of ["market", "fight", "chart"]) {
      const globe = `#${id} .picture-tools [data-act=language]`;
      expect(name(doc, globe)).toBe("Select language");
      expect(node(doc, `${globe} [data-icon=globe]`).getAttribute("aria-hidden")).toBe("true");
      expect(node(doc, globe).closest(".picture-actions [hidden]")).toBeNull();
      expect(node(doc, `#${id} .picture-tools .power`).hasAttribute("hidden")).toBe(id !== "market");
    }
  });

  it("재주 카드가 선박 형편을 가리면 글 상자로 옮기고 장면 전환과 크기 변경 뒤 다시 배치한다", () => {
    const html = preview("ko", rows, "all");
    let cardBottom = 218;
    const box = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.matches(".aids > .aid")) return new DOMRect(0, 100, 200, cardBottom - 100);
      if (this.matches(".sides")) return new DOMRect(0, 206, 200, 40);
      return new DOMRect();
    });
    try {
      const viewport = new PreviewWindow(265, 575, 1, "#fight");
      const doc = load(html, 265, 575, 1, viewport);
      const card = node(doc, "#fight .aid");
      expect(card.parentElement).toBe(node(doc, "#fight .panel"));
      expect(card.nextElementSibling).toBe(node(doc, "#fight .body"));
      const picker = node(doc, "#scene-picker") as HTMLSelectElement;
      picker.value = "fight-feint";
      picker.dispatchEvent(new Event("change"));
      expect(node(doc, "#fight-feint .panel > .aid + .body")).not.toBeNull();

      cardBottom = 206;
      viewport.innerWidth = 1000;
      viewport.dispatchEvent(new Event("resize"));
      expect(node(doc, "#fight-feint .aids > .aid")).not.toBeNull();

      picker.value = "fight";
      picker.dispatchEvent(new Event("change"));
      const fresh = load(html, 1000, 575, 1, new PreviewWindow(1000, 575, 1, "#fight"));
      expect(card.parentElement).toBe(node(doc, "#fight .aids"));
      expect(card.parentElement?.outerHTML).toBe(node(fresh, "#fight .aids").outerHTML);
    } finally {
      box.mockRestore();
    }
  });

  it("전체 견본에서 예상 이익·경고·이득 구매액이 같은 방문 시세에 연결되고, 재주는 보이는 수로 예측한다", () => {
    const doc = load(preview("ko", rows, "all"));
    const market = "#market-warning";
    expect(text(doc, `${market} .deal`)).toBe(T.port.deal.gain("종소리항", 3));
    expect(text(doc, `${market} .warn`)).toBe(T.port.warnSome(2, "종소리항"));
    expect(name(doc, `${market} [data-count=gain]`)).toBe("소금 이득 나는 2개 25G");
    expect(text(doc, "#fight-feint [data-move=iron] .mark > .sr")).toBe("선체 −1");
    expect(node(doc, "#fight-feint [data-move=iron]").querySelectorAll(".mark")).toHaveLength(1);
    expect(text(doc, "#fight .aid .act")).toBe(T.fight.use);
    expect(text(doc, "#fight .aid small")).toBe(T.fight.safe);
  });

  it("전체 견본에서는 다섯 탭과 아홉 전투 칸, 전체 항구·사건 약칭, 원래 이름 및 완성형 예외를 표시한다", () => {
    const allRows = rows;
    const full = "긴 항구 이름은 전체 문구로 읽습니다", event = "긴 사건 이름은 전체 문구로 읽습니다";
    const data = fixture(allRows, [["ports/salt/name", full], ["events/h-smoke/pill", event]], [["ports/salt/name", "항구"], ["events/h-smoke/pill", "사건"]]);
    data.places.push(["rapids", 0, "바람고개"]);
    const doc = load(preview("en", allRows, "all", data));
    expect(Array.from(doc.querySelectorAll("#market .tabs button"), (el) => el.textContent)).toEqual(Object.values(T.port.tabs));
    expect(Array.from(doc.querySelectorAll("#fight .moves [data-move]"), (el) => el.getAttribute("data-move"))).toEqual(["iron", "chain", "grape", "close", "open", "dodge", "mend", "board"]);
    expect(node(doc, "#fight .moves button:last-child").textContent).toContain(T.fight.mate);
    expect(doc.querySelectorAll("#short-titles [data-summary-port]")).toHaveLength(21);
    expect(doc.querySelectorAll("#short-titles [data-summary-event]")).toHaveLength(90);
    expect(text(doc, "#short-titles [data-summary-port=salt] [data-known]")).toBe("항구");
    expect(name(doc, "#short-titles [data-summary-port=salt] [data-known]")).toBe(full);
    expect(text(doc, "#short-titles [data-summary-event=h-smoke] [data-pill]")).toBe("사건");
    expect(name(doc, "#short-titles [data-summary-event=h-smoke] [data-pill]")).toBe(event);
    expect(text(doc, "#naming [data-place=rapids] .act")).toBe("바람고개");
    expect(text(doc, "#naming [data-entered-name]")).toBe("{n}$&<b>");
    expect(text(doc, '#job [data-copy="ui/port/giftGot/money"]')).toBe(T.port.giftGot(0, "", 0, 0));
    expect(text(doc, '#job [data-copy="ui/port/giftGot/none"]')).toBe(T.port.giftGot(null, "소금", 0, 2));
  });
});
