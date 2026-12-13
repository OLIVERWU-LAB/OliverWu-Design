/* Sound-only collection: original native embeds, one consistent reading layout. */
function soundDesignLanguage() {
  return typeof currentLanguage === "string" ? currentLanguage : "en";
}

function setSoundDesignCopy(element, english, chinese = english) {
  if (!element) return;
  element.dataset.soundCopyEn = english || "";
  element.dataset.soundCopyZh = window.zhCNTranslations?.get(english) || chinese || english || "";
  element.textContent = soundDesignLanguage() === "zh"
    ? element.dataset.soundCopyZh
    : element.dataset.soundCopyEn;
}

function updateSoundDesignLanguage(language = soundDesignLanguage()) {
  document.querySelectorAll("[data-sound-copy-en]").forEach((element) => {
    element.textContent = language === "zh"
      ? element.dataset.soundCopyZh || element.dataset.soundCopyEn
      : element.dataset.soundCopyEn;
  });
  document.querySelectorAll("[data-sound-alt-en]").forEach((image) => {
    image.alt = language === "zh" ? image.dataset.soundAltZh : image.dataset.soundAltEn;
  });
}

function soundDesignFigure(item, className) {
  const source = safeProjectAsset(item?.src);
  if (!source) return null;
  const figure = document.createElement("figure");
  figure.className = className;
  const image = document.createElement("img");
  image.src = versionProjectImageAsset(source);
  image.width = item.width;
  image.height = item.height;
  image.dataset.soundAltEn = item.alt || "";
  image.dataset.soundAltZh = item.altZh || item.alt || "";
  image.alt = soundDesignLanguage() === "zh" ? image.dataset.soundAltZh : image.dataset.soundAltEn;
  image.loading = "lazy";
  image.decoding = "async";
  figure.append(image);
  if (item.caption) {
    const caption = document.createElement("figcaption");
    setSoundDesignCopy(caption, item.caption, item.captionZh);
    figure.append(caption);
  }
  return figure;
}

const soundDesignLyricPlayers = new WeakMap();
const soundDesignPlayerOrigin = "https://w.soundcloud.com";

window.addEventListener("message", (event) => {
  if (event.origin !== soundDesignPlayerOrigin || !event.source) return;
  const player = soundDesignLyricPlayers.get(event.source);
  if (!player) return;
  let data;
  try {
    data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
  } catch {
    return;
  }
  if (data?.method === "ready") player.subscribe();
  if (data?.method === "getPosition") player.update(data.value);
  if (data?.method === "playProgress" || data?.method === "seek") player.update(data.value?.currentPosition);
});

function appendSoundDesignLyrics(media, lyrics) {
  const track = media.querySelector(".project-soundcloud-stack-item");
  const frame = track?.querySelector("iframe");
  if (!frame || !lyrics.lines?.length) return;
  track.querySelector("h5")?.remove();

  const heading = document.createElement("h4");
  heading.className = "sound-lyrics-heading";
  setSoundDesignCopy(heading, "Lyrics", "歌词");
  const viewport = document.createElement("div");
  viewport.className = "sound-lyrics-viewport";
  viewport.tabIndex = 0;
  viewport.setAttribute("role", "region");
  heading.id = "sound-lyrics-title";
  viewport.setAttribute("aria-labelledby", heading.id);
  const list = document.createElement("ol");
  list.className = "sound-lyrics-lines";

  const lines = lyrics.lines.map((line) => {
    const row = document.createElement("li");
    row.lang = line.lang || "en";
    if (line.emphasis) row.classList.add("sound-lyric-emphasis");
    row.textContent = line.text;
    if (line.translation) {
      const translation = document.createElement("span");
      translation.lang = "en";
      translation.className = "sound-lyric-translation";
      translation.textContent = line.translation;
      row.append(translation);
    }
    list.append(row);
    return row;
  });
  viewport.append(list);
  const panel = document.createElement("section");
  panel.className = "sound-lyrics";
  panel.append(heading, viewport);
  media.append(panel);

  let manualScrollTimer;
  function showScrollThumb() {
    viewport.setAttribute("data-manual-scroll", "");
    clearTimeout(manualScrollTimer);
    manualScrollTimer = setTimeout(() => viewport.removeAttribute("data-manual-scroll"), 850);
  }
  viewport.addEventListener("wheel", showScrollThumb, { passive: true });
  viewport.addEventListener("touchmove", showScrollThumb, { passive: true });
  viewport.addEventListener("keydown", (event) => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) showScrollThumb();
  });
  viewport.addEventListener("pointerdown", (event) => {
    if (viewport.getBoundingClientRect().right - event.clientX <= 12) showScrollThumb();
  }, { passive: true });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let activeIndex = -1;
  function update(position) {
    if (!frame.isConnected || !frame.hasAttribute("src") || !Number.isFinite(position)) return;
    const nextIndex = lyrics.lines.findLastIndex((line) => line.at * 1000 <= position);
    if (nextIndex === activeIndex) return;
    lines[activeIndex]?.removeAttribute("aria-current");
    activeIndex = nextIndex;
    const current = lines[activeIndex];
    current?.setAttribute("aria-current", "true");
    if (viewport.hasAttribute("data-manual-scroll")) return;
    const halfway = viewport.clientHeight / 2;
    viewport.scrollTo({
      top: current ? current.offsetTop + current.offsetHeight / 2 - halfway : 0,
      behavior: reduced.matches ? "instant" : "smooth",
    });
  }
  frame.addEventListener("load", () => {
    const source = frame.contentWindow;
    if (!source || !frame.hasAttribute("src")) return;
    const send = (method, value) => {
      source.postMessage(JSON.stringify({ method, value }), soundDesignPlayerOrigin);
    };
    function subscribe() {
      if (!frame.isConnected || !frame.hasAttribute("src")) return;
      send("addEventListener", "playProgress");
      send("addEventListener", "seek");
      send("getPosition", null);
    }
    soundDesignLyricPlayers.set(source, { update, subscribe });
    send("addEventListener", "ready");
  });
}

function renderSoundDesignBlock(block) {
  if (block.type !== "sound-showcase") return [];
  const root = document.createElement("section");
  root.className = "sound-showcase";
  (block.items || []).forEach((item, index) => {
    const article = document.createElement("article");
    article.className = `sound-project sound-project--${item.projectId}`;
    if (item.backdrop) {
      const artwork = soundDesignFigure(item.backdrop, "sound-project-backdrop");
      if (artwork) article.append(artwork);
    }
    const header = document.createElement("header");
    header.className = "sound-project-header";
    const meta = document.createElement("p");
    meta.className = "sound-project-meta";
    setSoundDesignCopy(
      meta,
      "PROJECT " + String(index + 1).padStart(2, "0") + (item.year ? " / " + item.year : ""),
      "项目 " + String(index + 1).padStart(2, "0") + (item.year ? " / " + item.year : ""),
    );
    const title = document.createElement("h3");
    setSoundDesignCopy(title, item.title, item.titleZh || item.title);
    header.append(meta, title);
    if (detailProjectCards.some((card) => card.dataset.projectId === item.projectId)) {
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "sound-project-jump";
      const jumpLabel = document.createElement("span");
      setSoundDesignCopy(jumpLabel, "View full project", "查看完整项目");
      const jumpIcon = document.createElement("span");
      jumpIcon.className = "sound-project-jump-icon";
      jumpIcon.setAttribute("aria-hidden", "true");
      jumpIcon.textContent = "↗";
      jump.append(jumpLabel, jumpIcon);
      jump.addEventListener("click", () => {
        const target = detailProjectCards.find((card) => card.dataset.projectId === item.projectId);
        if (target) openProject(target, { scrollY: projectReturnScrollY });
      });
      header.append(jump);
    }
    const layout = document.createElement("div");
    layout.className = "sound-project-layout";
    const context = document.createElement("aside");
    context.className = "sound-project-context";
    const coverSource = safeProjectAsset(item.cover);
    if (coverSource) {
      const cover = document.createElement("img");
      cover.src = versionProjectImageAsset(coverSource);
      cover.dataset.soundAltEn = item.coverAlt || `${item.title} artwork`;
      cover.dataset.soundAltZh = item.coverAltZh || `${item.titleZh || item.title} 项目图像`;
      cover.alt = soundDesignLanguage() === "zh" ? cover.dataset.soundAltZh : cover.dataset.soundAltEn;
      cover.width = 264;
      cover.height = 264;
      cover.loading = index === 0 ? "eager" : "lazy";
      cover.decoding = "async";
      context.append(cover);
    }
    const subtitle = document.createElement("h4");
    setSoundDesignCopy(subtitle, item.subtitle, item.subtitleZh || item.subtitle);
    const description = document.createElement("p");
    setSoundDesignCopy(description, item.description, item.descriptionZh || item.description);
    context.append(subtitle, description);
    if (item.roles?.length) {
      const credits = document.createElement("p");
      credits.className = "sound-project-credits";
      setSoundDesignCopy(credits,
        "My role\n" + item.roles.join(" · "),
        "我的分工\n" + (item.rolesZh || item.roles).join(" · "));
      context.append(credits);
    }
    const media = document.createElement("div");
    media.className = "sound-project-embeds";
    const blocks = [];
    if (item.video) {
      const videoTitle = soundDesignLanguage() === "zh"
        ? item.video.titleZh || item.video.title
        : item.video.title;
      blocks.push({ ...item.video, title: videoTitle, type: "video", layout: "full", caption: videoTitle });
    }
    if (item.projectId === "external-blood-vessel") blocks.push({
      type: "video", provider: "vimeo", id: "1222444084", layout: "full",
      title: soundDesignLanguage() === "zh" ? "功能原型测试" : "Functional Prototype Test",
      caption: soundDesignLanguage() === "zh" ? "功能原型 — 手势到声音的实时响应" : "Functional prototype — gesture-to-sound response"
    });
    if (item.loopVideos?.length) blocks.push({
      type: "utopia-video-trio", layout: "full", items: item.loopVideos
    });
    if (item.tracks?.length) blocks.push({
      type: "soundcloud-stack",
      layout: "full",
      tracks: item.tracks.map((track) => ({
        ...track,
        title: soundDesignLanguage() === "zh" ? track.titleZh || track.title : track.title,
      })),
    });
    // Shared renderer replaces its container's children. Render separately so
    // the authored image composition remains intact.
    const nativeMedia = document.createElement("div");
    renderProjectBlocks(nativeMedia, blocks);
    if (item.presentation === "story-textile") {
      article.classList.add("sound-project--story-textile");
      const storyboard = soundDesignFigure(item.storyboard, "sound-storyboard");
      const textile = soundDesignFigure(item.textile, "sound-textile");
      const row = document.createElement("div");
      row.className = "sound-textile-audio-row";
      if (storyboard) media.append(storyboard);
      if (textile) row.append(textile);
      row.append(...nativeMedia.children);
      media.append(row);
    } else {
      media.append(...nativeMedia.children);
    }
    const videoCopies = [];
    if (item.video) videoCopies.push([
      item.video.title,
      item.video.titleZh || item.video.title,
    ]);
    if (item.projectId === "external-blood-vessel") videoCopies.push([
      "Functional prototype — gesture-to-sound response",
      "功能原型 — 手势到声音的实时响应",
    ]);
    media.querySelectorAll(".project-content-video-caption").forEach((caption, captionIndex) => {
      const copy = videoCopies[captionIndex];
      if (copy) setSoundDesignCopy(caption, copy[0], copy[1]);
    });
    media.querySelectorAll(".project-soundcloud-stack-item h5").forEach((heading, trackIndex) => {
      const track = item.tracks?.[trackIndex];
      if (track) setSoundDesignCopy(heading, track.title, track.titleZh || track.title);
    });
    if (item.lyrics) appendSoundDesignLyrics(media, item.lyrics);
    layout.append(context, media);
    article.append(header, layout);
    root.append(article);
  });
  return [root];
}
