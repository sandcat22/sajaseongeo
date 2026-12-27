function normalize(s) {
  return s.replace(/\s+/gu, "").normalize("NFC")
    .replace(/\(\p{Script=Han}+\)|（\p{Script=Han}+）/gu, "");
}

function lookup(s) {
  const key = normalize(s);
  return window.IDIOMS.find(item => item.ko === key);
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

if (typeof module !== "undefined") module.exports = {normalize, lookup, suggest, wrapText};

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

  inputs.forEach((input,i) => {
    input.addEventListener("input", () => {
      if (input.getAttribute("aria-invalid") === "true") validate(input);
    });
    input.addEventListener("keydown", e => {
      if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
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
  let generation = 0;
  let previewURL;
  function clearPreview() {
    generation++;
    preview.replaceChildren();
    if (previewURL) URL.revokeObjectURL(previewURL);
    previewURL = null;
  }

  get("save").onclick = async () => {
    clearPreview();
    status.textContent = "";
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
    clearPreview();
    form.reset();
    cards.replaceChildren();
    status.textContent = "";
    get("result").hidden = true;
    get("start").hidden = false;
    inputs[0].focus();
  };

  get("copy").onclick = async () => {
    clearPreview();
    status.textContent = "";
    const current = generation;
    try {
      await navigator.clipboard.writeText(cards.innerText);
      if (current === generation) status.textContent = "결과를 복사했어요!";
    } catch {
      if (current !== generation) return;
      const selection = window.getSelection();
      selection?.selectAllChildren(cards);
      status.textContent = "자동 복사가 어려워요. 결과를 직접 복사해 주세요.";
    }
  };
}
