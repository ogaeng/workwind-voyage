import type { Job, View } from "../../../shared/schema";
import { RULES } from "../../../shared/game/rules";
import type { Env } from "../../app";
import { bondOf } from "../../../shared/game/bond";
import { icon } from "../../draw/icons";
import { actButton, make, portName, repBar, syncRows } from "../bits";
import { giftText, jobList, jobWhere } from "../jobs";
import { investCorner } from "./invest";
import type { PortView, Tab } from "./tab";

export function pierTab(env: Env): Tab {
  // ── 부두: 들어온 의뢰와 심부름, 맡은 일 ──
  const offersHead = make("h3");
  const mine = jobList(env, { head: () => (offersHead.hidden ? pier : offersHead), pack: true }); // 맡은 일은 맨 위에. 지금 건넬 것만 펴 두어 들어온 의뢰를 밀어내지 않는다

    const pier = make("div", "pier");
    const errandSuggest = document.createElement("p");
    errandSuggest.className = "dim";
    errandSuggest.hidden = true;
    const offerHost = document.createElement("div");
    const idlePier = document.createElement("span");
    idlePier.className = "dim";
    idlePier.hidden = true;
    // 현상금을 맡으면 갑판장의 말. 맡은 의뢰에 없으면 이 줄은 목록에서 빠진다.
    const huntNote = make("p", "dim");
    // 붉은 돛의 꿈인데 보통 현상금을 맡고 있으면 수배가 붙지 않는다
    const blocked = make("p", "lead");
    const bondHint = document.createElement("p");
    bondHint.className = "dim";
    // 항구의 주인: 누가 맡은 항구이고 우리를 어떻게 보는지
    const ownerRow = make("div", "item owner"), ownerFlag = make("i", "flag"), ownerMid = make("div", "mid"), ownerName = make("b"), ownerState = make("span", "tag"), ownerBar = repBar(), ownerNote = make("p", "dim"), sideNote = make("p", "dim");
    let ownerSig = "", revision = -1;
    const investing = investCorner(env);
    ownerRow.dataset.owner = "";
    const ownerHead = make("p", "who");
    ownerHead.append(ownerName, ownerState);
    ownerMid.append(ownerHead, ownerBar.el);
    ownerRow.append(ownerFlag, ownerMid, ownerNote);
    pier.append(mine.el, ownerRow, investing.el, blocked, offersHead, errandSuggest, sideNote, offerHost, idlePier, huntNote, bondHint);

    type JobRow = {
      job: Job;
      el: HTMLElement;
      ask: HTMLElement;
      where: HTMLElement;
      pay: HTMLElement;
      gift: HTMLElement;
      likes: HTMLElement;
      dislikes: HTMLElement;
      accept: HTMLButtonElement;
      acceptLabel: HTMLElement;
      acceptReason: HTMLElement;
      revision: number;
    };

    /** 들어온 의뢰 한 줄. */
    function jobRow(job: Job): JobRow {
      const el = document.createElement("div");
      el.className = "item";
      el.dataset.job = job.id;
      const ask = document.createElement("p");
      const facts = document.createElement("p");
      facts.className = "facts";
      const where = document.createElement("span");
      // 삯은 태운 선원에 따라 달라지므로 화면을 고칠 때마다 다시 적는다. 들어온 의뢰의 삯은 [맡기] 단추 안에 있다.
      const pay = make("small");
      where.id = `where-offer-${job.id}`; // 단추가 어느 의뢰의 것인지 들려준다
      facts.append(where);
      const gift = document.createElement("span"); // 덤의 글도 화면을 고칠 때마다 다시 적는다
      if (job.gift !== null) {
        gift.className = "tag want";
        facts.append(gift);
      }
      const likes = make("span", "up"), dislikes = make("span", "down");
      if (job.side !== undefined) facts.append(likes, dislikes);
      el.append(ask, facts);
      const accept = actButton("accept", () => env.act({ type: "accept", job: job.id }));
      accept.className = "act";
      const acceptLabel = make("span");
      accept.append(acceptLabel, pay);
      accept.setAttribute("aria-describedby", where.id);
      const acceptReason = make("span", "dim");
      acceptReason.hidden = true;
      el.append(accept, acceptReason);
      return { job, el, ask, where, pay, gift, likes, dislikes, accept, acceptLabel, acceptReason, revision: -1 };
    }

    type ErrandOffer = { el: HTMLElement; jobId: string; where: HTMLElement; btn: HTMLButtonElement; label: HTMLElement; pay: HTMLElement };
    let errandOffer: ErrandOffer | null = null;
    const offerRows = new Map<string, JobRow>();

    function updatePier(v: View, port: PortView, online: boolean): void {
      const copy = env.copy, { T, LINES, FACTION_TEXT, STANDING_TEXT, cat } = copy, P = T.port;
      const relabel = revision !== env.copyRevision;
      if (relabel) {
        revision = env.copyRevision;
        offersHead.textContent = P.offers;
        errandSuggest.textContent = LINES.errand;
        idlePier.textContent = LINES.idlePier;
        huntNote.textContent = LINES.hunt;
        blocked.textContent = LINES.wantedBlocked;
        bondHint.textContent = P.bondHint;
        sideNote.textContent = LINES.side;
      }
      const free = v.cells.max - v.cells.used;
      // 들어온 의뢰와 심부름.
      const offerNodes: HTMLElement[] = [];
      if (port.errand !== null) {
        errandSuggest.hidden = false;
        if (errandOffer === null || errandOffer.jobId !== port.errand.id) {
          const el = document.createElement("div");
          el.className = "item";
          el.dataset.job = port.errand.id;
          const facts = document.createElement("p");
          facts.className = "facts";
          const where = document.createElement("span");
          facts.append(where);
          const btn = actButton("errand", () => env.act({ type: "errand" }));
          btn.className = "act";
          const label = make("span"), pay = make("small");
          btn.append(label, pay);
          el.append(facts, btn);
          errandOffer = { el, jobId: port.errand.id, where, btn, label, pay };
        }
        errandOffer.label.textContent = P.errand;
        errandOffer.pay.textContent = P.pay(port.errand.pay);
        errandOffer.where.textContent = P.errandNote(portName(v, copy, port.errand.to));
        errandOffer.btn.disabled = !online;
        offerNodes.push(errandOffer.el);
      } else {
        errandSuggest.hidden = true;
      }
      for (const id of offerRows.keys()) if (!port.offers.some(job => job.id === id)) offerRows.delete(id);
      for (const job of port.offers) {
        let row = offerRows.get(job.id);
        if (!row || row.job.text !== job.text || row.job.side?.up !== job.side?.up ||
            row.job.side?.down !== job.side?.down || (row.job.gift === null) !== (job.gift === null)) {
          row = jobRow(job);
          offerRows.set(job.id, row);
        }
        if (row.revision !== revision) {
          row.revision = revision;
          row.ask.textContent = cat.jobs.find((t) => t.id === job.text)?.ask ?? "";
          row.acceptLabel.textContent = P.accept;
          if (job.side !== undefined) {
            row.likes.textContent = P.likes(FACTION_TEXT[job.side.up].name);
            row.dislikes.textContent = P.dislikes(FACTION_TEXT[job.side.down].name);
          }
        }
        row.where.textContent = jobWhere(v, copy, job);
        row.pay.textContent = P.pay(job.pay);
        row.gift.textContent = giftText(v, job, copy);
        let reasonText: string | null = null;
        if (v.jobs.length >= RULES.jobsMax) reasonText = P.jobsFull;
        else if (job.kind === "hunt" && v.jobs.some((j) => j.kind === "hunt")) reasonText = P.oneHunt;
        else if (free < job.cells) reasonText = P.noRoom(job.cells);
        row.accept.disabled = !online || reasonText !== null;
        row.acceptReason.hidden = !online || reasonText === null;
        row.acceptReason.textContent = reasonText ?? "";
        offerNodes.push(row.el);
      }
      offersHead.hidden = offerNodes.length === 0;
      syncRows(offerHost, offerNodes);

      const taken = mine.update(v, online);

      const o = port.owner;
      ownerRow.hidden = o === null;
      if (o !== null) {
        const sig = JSON.stringify([o, v.rep[o.id]]);
        if (sig !== ownerSig) {
          ownerSig = sig;
          ownerRow.dataset.owner = o.id;
          ownerFlag.replaceChildren(icon(o.id, 30));
          ownerState.className = `tag ${o.standing}`;
          ownerBar.update(v.rep[o.id]);
        }
        ownerName.textContent = FACTION_TEXT[o.id].name;
        ownerState.textContent = STANDING_TEXT[o.standing];
        if (relabel || !ownerRow.hasAttribute("aria-label")) ownerRow.setAttribute("aria-label", P.owner);
        // 처음에는 세력이 무엇인지, 막혔거나 풀렸으면 무엇이 달라지는지 말한다
        const quiet = v.rep.blue === 0 && v.rep.lamp === 0 && v.rep.red === 0;
        ownerNote.textContent = o.standing === "hostile" ? LINES.hostile : quiet ? LINES.repOpen : o.standing === "warm" || o.standing === "kin" ? (o.id === "red" ? LINES.redWarm : LINES.warm) : FACTION_TEXT[o.id].line;
      }
      sideNote.hidden = !port.offers.some((job) => job.side !== undefined);

      // 맡은 의뢰에 현상금이 있으면 갑판장의 말을 맨 아래에 둔다.
      huntNote.hidden = !v.jobs.some((job) => job.kind === "hunt");
      investing.update(v, port, online);

      idlePier.hidden = offerNodes.length > 0 || taken > 0 || port.owner?.standing === "hostile"; // 의뢰를 안 주는 항구를 한산하다고 하지 않는다
    }

  function update(v: View, port: PortView, online: boolean): void {
    blocked.hidden = v.captain.wanted === null || !v.captain.wanted.blocked || v.captain.wanted.left.length === 0;
    bondHint.hidden = bondOf(v, port.id) === 3;
    updatePier(v, port, online);
  }

  return { el: pier, update, leave: mine.leave }; // 칸을 옮기면 그만두기 확인이 풀린다
}
