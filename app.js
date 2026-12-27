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

if (typeof module !== "undefined") module.exports = {normalize, lookup, suggest};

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

  get("reset").onclick = () => {
    form.reset();
    cards.replaceChildren();
    status.textContent = "";
    get("result").hidden = true;
    get("start").hidden = false;
    inputs[0].focus();
  };

  get("copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(cards.innerText);
      status.textContent = "결과를 복사했어요!";
    } catch {
      const selection = window.getSelection();
      selection?.selectAllChildren(cards);
      status.textContent = "자동 복사가 어려워요. 결과를 직접 복사해 주세요.";
    }
  };
}
