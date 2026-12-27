function normalize(s) {
  return s.replace(/\s+/gu, "").normalize("NFC")
    .replace(/\(\p{Script=Han}+\)|（\p{Script=Han}+）/gu, "");
}

function lookup(s) {
  const key = normalize(s);
  return window.IDIOMS.find(item => item.ko === key);
}

const initials = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const vowels = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const finals = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
const splitJamo = {
  ㅘ:"ㅗㅏ", ㅙ:"ㅗㅐ", ㅚ:"ㅗㅣ", ㅝ:"ㅜㅓ", ㅞ:"ㅜㅔ", ㅟ:"ㅜㅣ", ㅢ:"ㅡㅣ",
  ㄳ:"ㄱㅅ", ㄵ:"ㄴㅈ", ㄶ:"ㄴㅎ", ㄺ:"ㄹㄱ", ㄻ:"ㄹㅁ", ㄼ:"ㄹㅂ",
  ㄽ:"ㄹㅅ", ㄾ:"ㄹㅌ", ㄿ:"ㄹㅍ", ㅀ:"ㄹㅎ", ㅄ:"ㅂㅅ"
};

function decompose(word) {
  let parts = "";
  for (const ch of word) {
    const n = ch.charCodeAt(0) - 0xac00;
    if (n < 0) {
      parts += splitJamo[ch] || ch;
      continue;
    }
    const lead = initials[Math.floor(n / 588)];
    const vowel = vowels[Math.floor(n / 28) % 21];
    const tail = finals[n % 28].trim();
    parts += lead + (splitJamo[vowel] || vowel) + (splitJamo[tail] || tail);
  }
  return parts;
}

function searchMatches(query, limit = 6) {
  const key = normalize(query).replace(/[\u318D\u318E\u119E\u11A2\u00B7\u2025]+$/u, "");
  if (key.length < 2 || !/^[가-힣ㄱ-ㅎㅏ-ㅣ]+$/.test(key) || limit <= 0) return [];
  const parts = decompose(key);
  const matches = [];
  for (const {ko} of window.IDIOMS) {
    const syllables = [...ko].map(decompose);
    for (let start = 0; start < syllables.length; start++) {
      let end = start;
      let candidate = "";
      while (end < syllables.length && candidate.length < parts.length) {
        candidate += syllables[end++];
      }
      if (candidate.startsWith(parts)) {
        matches.push({ko, start, end});
        break;
      }
    }
  }
  if (!matches.length && key.length >= 3) {
    const prefix = key.slice(0, 2);
    for (const {ko} of window.IDIOMS) {
      if (ko.startsWith(prefix)) matches.push({ko, start:0, end:2});
    }
  }
  return matches.sort((a,b) => a.start - b.start).slice(0, Math.min(limit, 6));
}

function search(query, limit = 6) {
  return searchMatches(query, limit).map(({ko}) => ko);
}

function suggest(s) {
  const key = normalize(s);
  return window.IDIOMS.map(({ko}) => ({
    ko, score: [...ko].filter((ch, i) => ch === key[i]).length
  })).filter(({ko, score}) => ko !== key && score >= 2)
    .sort((a,b) => b.score - a.score).slice(0,3).map(item => item.ko);
}

function wrapText(text, maxWidth, measure) {
  const lines = [];
  let line = "";
  for (const word of text.match(/\S+/gu) || []) {
    const candidate = line ? line + " " + word : word;
    if (measure(candidate) <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const ch of word) {
      if (line && measure(line + ch) > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

if (typeof module !== "undefined") module.exports = {normalize, lookup, search, suggest, wrapText};

if (typeof document !== "undefined") {
  const get = id => document.getElementById(id);
  const form = document.querySelector("form");
  const inputs = [...form.querySelectorAll("input")];
  const topics = [["인생관","life"], ["연애관","love"], ["우정관","friend"]];
  const cards = get("cards");
  const status = get("status");

  function validate(input) {
    const key = normalize(input.value);
    const error = !key ? "사자성어를 입력해 주세요." :
      /^[가-힣]{4}$/.test(key) ? "" : "한글 네 글자로 적어 주세요.";
    get(input.getAttribute("aria-describedby")).textContent = error;
    input.setAttribute("aria-invalid", String(!!error));
    return !error;
  }

  let closeMenu = () => {};
  inputs.forEach((input,i) => {
    const list = get("list" + (i+1));
    let active = -1;
    function close() {
      active = -1;
      list.hidden = true;
      list.replaceChildren();
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      closeMenu = () => {};
    }
    function choose(ko) {
      input.blur();
      input.value = ko;
      validate(input);
      close();
      (inputs[i+1] || form.querySelector("button")).focus();
    }
    input.addEventListener("blur", close);
    input.addEventListener("input", () => {
      closeMenu();
      if (input.getAttribute("aria-invalid") === "true") validate(input);
      const key = normalize(input.value);
      const matches = searchMatches(key);
      if (!matches.length || (matches.length === 1 && matches[0].ko === key)) return;
      matches.forEach(({ko, start, end}, j) => {
        const option = document.createElement("div");
        option.id = list.id + "-" + j;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        const name = document.createElement("span");
        for (const [index, ch] of [...ko].entries()) {
          const letter = document.createElement("span");
          letter.textContent = ch;
          if (index >= start && index < end) letter.className = "match";
          name.append(letter);
        }
        option.append(name);
        const hanja = document.createElement("span");
        hanja.className = "hanja";
        hanja.textContent = lookup(ko).hanja;
        option.append(hanja);
        option.addEventListener("pointerdown", e => e.preventDefault());
        option.addEventListener("mousedown", e => e.preventDefault());
        option.addEventListener("click", () => choose(ko));
        list.append(option);
      });
      closeMenu = close;
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    });
    input.addEventListener("keydown", e => {
      if (e.key === "Escape") return close();
      if (e.isComposing || e.keyCode === 229) return;
      if (!list.hidden && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const count = list.children.length;
        const down = e.key === "ArrowDown";
        active = active < 0 ? (down ? 0 : count-1) : (active + (down ? 1 : -1) + count) % count;
        [...list.children].forEach((option,j) => option.setAttribute("aria-selected", String(j === active)));
        const option = list.children[active];
        input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({block:"nearest"});
        return;
      }
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (active >= 0) return list.children[active].click();
      if (i === 2) form.requestSubmit();
      else if (validate(input)) inputs[i+1].focus();
    });
  });

  function makeCard(key, i) {
    const [title, field] = topics[i];
    const idiom = lookup(key);
    const card = document.createElement("article");
    function add(tag, text) {
      const el = document.createElement(tag);
      el.textContent = text;
      card.append(el);
    }
    add("h3", (i+1) + ". " + title);
    if (idiom) {
      add("strong", key + "(" + idiom.hanja + ")");
      add("p", idiom.meaning);
      add("p", idiom[field]);
    } else {
      add("strong", key);
      add("p", "아직 준비되지 않은 성어예요");
      const matches = suggest(key);
      if (matches.length) add("p", "혹시 이 중에 있나요? " + matches.join(" · "));
    }
    return card;
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    closeMenu();
    const invalid = inputs.filter(input => !validate(input));
    if (invalid.length) return invalid[0].focus();
    cards.replaceChildren(...inputs.map((input,i) => makeCard(normalize(input.value), i)));
    get("start").hidden = true;
    get("result").hidden = false;
    document.querySelector("h2").focus();
  });

  function drawResult() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    const ctx = canvas.getContext("2d");
    const chalk = "#fffdf1";
    const styles = [
      ["bold 36px", "#ffe583", 54],
      ["bold 52px", chalk, 80],
      ["36px", "#d1e4db", 54],
      ["40px", chalk, 64]
    ];
    let y = 168;
    const layout = [...cards.querySelectorAll("article")].map(card => {
      const top = y;
      y += 40;
      const blocks = [...card.children].map((child, i) => {
        const [size, color, step] = styles[i];
        const font = size + ' "Malgun Gothic", sans-serif';
        ctx.font = font;
        const lines = wrapText(child.textContent, 904, s => ctx.measureText(s).width);
        const start = y;
        y += lines.length * step + 12;
        return {font, color, step, lines, start};
      });
      y += 24;
      const height = y - top;
      y += 32;
      return {top, height, blocks};
    });

    canvas.height = y + 80;
    const board = ctx.createLinearGradient(0, 0, 1080, canvas.height);
    board.addColorStop(0, "#225949");
    board.addColorStop(1, "#103d34");
    ctx.fillStyle = board;
    ctx.fillRect(0, 0, 1080, canvas.height);
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = chalk;
    ctx.font = 'bold 64px "Batang", serif';
    ctx.fillText(get("result").querySelector("h2").textContent, 540, 88);
    ctx.font = "30px sans-serif";
    ctx.fillStyle = "#c4d7cd";
    ctx.fillText("sandcat22.github.io/sajaseongeo", 540, y + 24);
    ctx.textAlign = "left";
    ctx.strokeStyle = "#91b4a6";
    ctx.lineWidth = 2;
    for (const {top, height, blocks} of layout) {
      ctx.fillStyle = "#153f35";
      ctx.fillRect(44, top, 992, height);
      ctx.strokeRect(44, top, 992, height);
      for (const {font, color, step, lines, start} of blocks) {
        ctx.font = font;
        ctx.fillStyle = color;
        lines.forEach((line, i) => ctx.fillText(line, 88, start + (i + 0.5) * step));
      }
    }
    return canvas;
  }

  const preview = get("preview");
  const shareText = get("shareText");
  const invitation = "지금 생각나는 사자성어 3개만 적어 보세요. 내 속마음이 나와요!\nhttps://sandcat22.github.io/sajaseongeo/";
  let generation = 0;
  let previewURL;
  function clearPreview() {
    generation++;
    status.textContent = "";
    shareText.hidden = true;
    shareText.value = "";
    preview.replaceChildren();
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = null;
  }

  get("save").onclick = async () => {
    clearPreview();
    const current = generation;
    const blobPromise = new Promise((resolve, reject) => {
      drawResult().toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG")), "image/png");
    });
    try {
      // Safari requires write() during the click, before PNG encoding finishes.
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const writing = navigator.clipboard.write([new ClipboardItem({"image/png": blobPromise})]);
        await Promise.all([blobPromise, writing]);
        if (current === generation) {
          preview.textContent = "클립보드에 복사했어요! 카페 글쓰기 화면에서 붙여넣기(Ctrl+V) 하세요";
        }
        return;
      }
    } catch {
      // Reuse the same PNG for manual copying if clipboard access fails.
    }
    try {
      const blob = await blobPromise;
      if (current !== generation) return;
      previewURL = URL.createObjectURL(blob);
      const image = document.createElement("img");
      image.alt = "사자성어 결과 사진";
      image.src = previewURL;
      const hint = document.createElement("p");
      hint.textContent = "자동 복사가 안 되는 브라우저예요. 사진을 길게 눌러(PC 는 오른쪽 클릭) 복사하거나 저장하세요";
      preview.append(hint, image);
    } catch {
      if (current === generation) preview.textContent = "사진을 만들지 못했어요. 다시 시도해 주세요.";
    }
  };

  get("reset").onclick = () => {
    closeMenu();
    clearPreview();
    form.reset();
    cards.replaceChildren();
    get("result").hidden = true;
    get("start").hidden = false;
    inputs[0].focus();
  };

  get("copy").onclick = async () => {
    clearPreview();
    const current = generation;
    try {
      await navigator.clipboard.writeText(invitation);
      if (current === generation) status.textContent = "추천 링크를 복사했어요! 카톡이나 카페에 붙여넣기 하세요";
    } catch {
      if (current !== generation) return;
      status.textContent = "길게 눌러(또는 Ctrl+C) 복사해 주세요";
      shareText.value = invitation;
      shareText.hidden = false;
      shareText.focus();
      shareText.select();
    }
  };
}
