/* ==========================================================================
   ui.js — design / experience layer for Blog Post Explorer.

   UI only. script.js stays untouched: this file never changes its logic, it
   only WATCHES the elements script.js creates and adds presentation on top.

     1. Hero counters         (100 / 500 / 10 count up on every load)
     2. Loading / error state (skeletons, error panel, retry)
     3. Card decoration       (image, topic, number, accessibility)
     4. Magazine layout       (spotlight, fresh, latest, quick, more)
     5. Load more posts       (shows posts in small batches)
     6. Comments              (count bar, avatars, smooth hide)
     7. Scroll effects        (reveal, top bar, back to top)
   ========================================================================== */

(() => {
    "use strict";

    const $ = (selector) => document.querySelector(selector);

    const container = $("#posts-container");
    const loadingText = $("#posts-loading");
    if (!container || !loadingText) return;

    const main = $("#stories");
    const errorPanel = $("#ui-error");
    const retryButton = $("#ui-retry");
    const pager = $("#ui-pager");
    const pagerLabel = $("#ui-pager-label");
    const progressBar = $("#ui-progress");
    const loadMoreButton = $("#ui-load-more");
    const masthead = $("#ui-masthead");
    const topButton = $("#ui-top");

    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const FIRST_BATCH = 24; // 18 in the top sections + 6 in "More stories"
    const NEXT_BATCH = 9;

    let cards = [];
    let visibleCount = 0;
    let layoutBuilt = false;
    let blocks = [];
    let moreGrid = null;

    // Tells the stylesheet that the enhanced experience is active.
    document.documentElement.classList.add("ui-ready");

    /* ---------------------------------------------------------------------
       1. Hero counters — count up from 0 every time the page loads
       --------------------------------------------------------------------- */
    function startCounters() {
        const numbers = document.querySelectorAll("[data-count]");
        if (!numbers.length) return;

        const DURATION = 1900;
        const easeOut = (t) => 1 - Math.pow(1 - t, 4);

        const run = (element, delay) => {
            const target = Number(element.dataset.count) || 0;
            const begin = performance.now() + delay;

            const step = (now) => {
                const progress = Math.min(Math.max((now - begin) / DURATION, 0), 1);
                element.textContent = Math.round(target * easeOut(progress));
                if (progress < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        };

        if (reduceMotion) return; // the final numbers are already in the HTML

        numbers.forEach((element) => { element.textContent = "0"; });

        const begin = () => numbers.forEach((element, index) => run(element, 450 + index * 140));

        // Start when the numbers are on screen (covers a refresh that keeps the scroll position).
        const stats = $(".hero__stats");
        if (!("IntersectionObserver" in window) || !stats) return begin();

        const watcher = new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return;
            watcher.disconnect();
            begin();
        }, { threshold: 0.6 });
        watcher.observe(stats);
    }

    /* ---------------------------------------------------------------------
       Photo library — grouped by topic, all cropped to 1200 x 630.
       --------------------------------------------------------------------- */
    const TOPICS = [
        { name: "Technology", photos: ["1518770660439-4636190af475", "1461749280684-dccba630e2f6", "1498050108023-c5249f4df085", "1517694712202-14dd9538aa97", "1555066931-4365d14bab8c", "1526374965328-7f61d4dc18c5", "1550751827-4bd374c3f58b", "1488590528505-98d2b5aba04b", "1531297484001-80022131f5a1"] },
        { name: "Travel", photos: ["1476514525535-07fb3b4ae5f1", "1469854523086-cc02fe5d8800", "1488646953014-85cb44e25828", "1507525428034-b723cf961d3e", "1500530855697-b586d89ba3ee", "1501785888041-af3ef285b470"] },
        { name: "Design", photos: ["1561070791-2526d30994b5", "1541462608143-67571c6738dd", "1558655146-9f40138edfeb", "1513542789411-b6a5d4f31634", "1509395176047-4a66953fd231"] },
        { name: "Food", photos: ["1504674900247-0877df9cc836", "1540189549336-e6e99c3679fe", "1565299624946-b28f40a0ae38", "1512621776951-a57141f2eefd", "1495474472287-4d71bcdd2085", "1509042239860-f550ce710b93"] },
        { name: "Science", photos: ["1451187580459-43490279c0fa", "1446776811953-b23d57bd21aa", "1532094349884-543bc11b234d", "1507413245164-6160d8298b31", "1462331940025-496dfbfc7564", "1419242902214-272b3f66ee7a"] },
        { name: "Nature", photos: ["1506905925346-21bda4d32df4", "1441974231531-c6227db76b6e", "1470071459604-3b5ec3a7fe05", "1447752875215-b2761acb3c5d", "1433086966358-54859d0ed716", "1472214103451-9374bd1c798e", "1426604966848-d7adac402bff"] },
        { name: "Business", photos: ["1454165804606-c3d57bc86b40", "1460925895917-afdab827c52f", "1519389950473-47ba0277781c", "1556761175-5973dc0f32e7", "1542744173-8e7e53415bb0", "1507679799987-c73779587ccf", "1444653614773-995cb1ef9efa"] },
        { name: "Culture", photos: ["1481627834876-b7833e8f5570", "1493225457124-a3eb161ffa5f", "1512820790803-83ca734da794", "1524995997946-a1c2e315a42f", "1511671782779-c97d3d27a1d4", "1507842217343-583bb7270b66"] },
        { name: "Cities", photos: ["1449824913935-59a10b8d2000", "1486406146926-c627a92ad1ab", "1477959858617-67f85cf4f1df", "1480714378408-67cf0d13bc1b", "1487958449943-2429e8be8625"] },
        { name: "Wellness", photos: ["1506126613408-eca07ce68773", "1517836357463-d25dfeac3438", "1544367567-0f2fcb009e0b", "1499209974431-9dddcece7f88"] }
    ];

    // Mix the topics so neighbouring posts never share a topic or a photo.
    const LIBRARY = [];
    for (let round = 0; round < 9; round++) {
        TOPICS.forEach((topic) => {
            if (topic.photos[round]) LIBRARY.push({ topic: topic.name, photo: topic.photos[round] });
        });
    }

    const photoUrl = (photo, width) =>
        `https://images.unsplash.com/photo-${photo}?auto=format&fit=crop&w=${width}&h=${Math.round(width * 630 / 1200)}&q=70`;

    const pad = (number) => String(number).padStart(3, "0");

    // Which sizes the browser should pick for each card style.
    const SIZES = {
        lead: "(min-width: 1100px) 740px, 100vw",
        mini: "(min-width: 700px) 180px, 110px",
        row: "(min-width: 1100px) 340px, (min-width: 700px) 36vw, 100vw",
        tile: "(min-width: 1100px) 300px, (min-width: 700px) 46vw, 100vw"
    };

    /* ---------------------------------------------------------------------
       2. Page state: loading / error / ready
       --------------------------------------------------------------------- */
    function syncPageState() {
        const text = loadingText.textContent.trim();
        let state = "ready";

        if (/loading/i.test(text)) state = "loading";
        else if (text !== "") state = "error";
        else if (!cards.length && !container.children.length) state = "loading";

        main.dataset.state = state;
        errorPanel.hidden = state !== "error";
    }

    new MutationObserver(syncPageState).observe(loadingText, {
        childList: true,
        characterData: true,
        subtree: true
    });

    retryButton.addEventListener("click", () => window.location.reload());

    /* ---------------------------------------------------------------------
       3. Card decoration
       --------------------------------------------------------------------- */
    function decorateCard(card) {
        if (card.classList.contains("post")) return;

        const index = cards.length;
        const entry = LIBRARY[index % LIBRARY.length];

        // Elements created by script.js, in the order it appends them.
        const title = card.querySelector("h2");
        const excerpt = card.querySelector("h2 + p");
        const button = card.querySelector("button");
        const status = button ? button.nextElementSibling : null;
        const comments = status ? status.nextElementSibling : null;
        if (!title || !excerpt || !button || !status || !comments) return;

        card.classList.add("post");
        card.hidden = true; // shown in batches
        title.classList.add("post__title");
        title.title = title.textContent; // full title on hover, the card shows a short version
        excerpt.classList.add("post__excerpt");
        button.classList.add("post__button");
        button.setAttribute("aria-expanded", "false");
        status.classList.add("post__status");
        status.setAttribute("role", "status");
        comments.classList.add("post__comments");
        comments.id = `comments-${index + 1}`;
        button.setAttribute("aria-controls", comments.id);

        // Image (the source is set once the card knows its layout)
        const media = document.createElement("figure");
        media.className = "post__media";
        const image = document.createElement("img");
        image.width = 1200;
        image.height = 630;
        image.alt = `${entry.topic} photograph`;
        image.decoding = "async";
        image.loading = index === 0 ? "eager" : "lazy";
        if (index === 0) image.fetchPriority = "high";
        image.dataset.photo = entry.photo;
        image.addEventListener("load", () => media.classList.add("is-loaded"));
        image.addEventListener("error", () => {
            // First fallback: another photo service. Second: a plain panel.
            if (!image.dataset.fallback) {
                image.dataset.fallback = "1";
                image.removeAttribute("srcset");
                image.src = `https://picsum.photos/seed/post-${index + 1}/1200/630`;
            } else {
                media.classList.add("is-empty");
                image.remove();
            }
        });
        media.append(image);

        // Topic + story number
        const meta = document.createElement("div");
        meta.className = "post__meta";
        const topic = document.createElement("span");
        topic.className = "post__topic";
        topic.textContent = entry.topic;
        const number = document.createElement("span");
        number.className = "post__number";
        number.textContent = `No. ${pad(index + 1)}`;
        meta.append(topic, number);

        card.prepend(media, meta);
        cards.push(card);
    }

    function setVariant(card, variant) {
        card.classList.add(`post--${variant}`);

        const image = card.querySelector(".post__media img");
        if (!image || image.src) return;

        const photo = image.dataset.photo;
        image.sizes = SIZES[variant];
        image.srcset = `${photoUrl(photo, 400)} 400w, ${photoUrl(photo, 800)} 800w, ${photoUrl(photo, 1200)} 1200w`;
        image.src = photoUrl(photo, variant === "lead" ? 1200 : 800);
    }

    /* ---------------------------------------------------------------------
       4. Magazine layout (built once)
       --------------------------------------------------------------------- */
    function make(tag, className, ...children) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        element.append(...children);
        return element;
    }

    function sectionHead(count, first, accent, id) {
        const head = make("div", "section-head",
            make("div", "",
                make("span", "eyebrow", `${count} ${count === 1 ? "story" : "stories"}`),
                make("h2", "section-title", `${first} `, make("em", "", accent))));
        if (id) head.id = id;
        return head;
    }

    function buildLayout() {
        if (layoutBuilt || !cards.length) return;
        layoutBuilt = true;

        let start = 0;
        const take = (amount, variant) => {
            const group = cards.slice(start, start + amount);
            group.forEach((card) => setVariant(card, variant));
            start += amount;
            return group;
        };

        const lead = take(1, "lead");
        const side = take(3, "mini");
        const fresh = take(4, "tile");
        const latest = take(5, "row");
        const quick = take(5, "mini");
        const rest = take(cards.length, "tile");

        moreGrid = make("div", "tiles", ...rest);

        const spotlight = make("div", "block",
            make("div", "wrap",
                sectionHead(lead.length + side.length, "Top", "stories", "spotlight"),
                make("div", "spotlight",
                    make("div", "spotlight__main", ...lead),
                    make("div", "spotlight__side", ...side))));

        const band = make("div", "block block--dark",
            make("div", "wrap",
                sectionHead(fresh.length, "Fresh", "reads", "fresh"),
                make("div", "tiles tiles--four", ...fresh)));

        const split = make("div", "block",
            make("div", "wrap split",
                make("div", "",
                    sectionHead(latest.length, "Latest", "stories", "latest"),
                    make("div", "feed", ...latest)),
                make("aside", "sidebar",
                    sectionHead(quick.length, "Quick", "reads", "quick"),
                    make("div", "sidebar__list", ...quick))));

        const more = make("div", "block",
            make("div", "wrap",
                sectionHead(rest.length, "More", "stories", "more"),
                moreGrid));

        blocks = [spotlight, band, split, more];
        container.append(...blocks);

        cards.forEach((card) => revealer && revealer.observe(card));
    }

    // A card that arrives after the layout exists simply joins "More stories".
    function addLateCard(card) {
        decorateCard(card);
        if (!card.classList.contains("post")) return;
        setVariant(card, "tile");
        moreGrid.append(card);
        if (revealer) revealer.observe(card);
    }

    /* ---------------------------------------------------------------------
       5. Load more posts
       --------------------------------------------------------------------- */
    const revealer = "IntersectionObserver" in window
        ? new IntersectionObserver((entries) => {
            entries
                .filter((entry) => entry.isIntersecting)
                .forEach((entry, index) => {
                    entry.target.style.setProperty("--delay", `${index * 80}ms`);
                    entry.target.classList.add("is-visible");
                    revealer.unobserve(entry.target);
                });
        }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 })
        : null;

    function showUpTo(count) {
        visibleCount = Math.min(count, cards.length);

        cards.forEach((card, index) => {
            const show = index < visibleCount;
            if (card.hidden === !show) return;
            card.hidden = !show;
            if (show && !revealer) card.classList.add("is-visible");
        });

        // Hide a section that has nothing to show yet.
        blocks.forEach((block) => {
            block.hidden = !block.querySelector(".post:not([hidden])");
        });

        updatePager();
    }

    function updatePager() {
        const total = cards.length;
        if (!total) return;

        const remaining = total - visibleCount;
        const summary = `Showing ${visibleCount} of ${total} stories`;

        pager.hidden = false;
        progressBar.style.width = `${(visibleCount / total) * 100}%`;
        loadMoreButton.hidden = remaining === 0;
        pagerLabel.textContent = remaining === 0
            ? `You're all caught up — all ${total} stories are showing.`
            : summary;
    }

    loadMoreButton.addEventListener("click", () => showUpTo(visibleCount + NEXT_BATCH));

    /* ---------------------------------------------------------------------
       6. Comments + per-card loading state
       --------------------------------------------------------------------- */
    const closeTimers = new WeakMap();

    function syncCardStatus(status) {
        const card = status.parentElement;
        const text = status.textContent.trim();
        const isLoading = /loading/i.test(text);

        card.classList.toggle("is-loading", isLoading);
        card.classList.toggle("is-error", text !== "" && !isLoading);
    }

    function decorateComments(box) {
        const items = [...box.children].filter((child) => !child.classList.contains("comments__bar"));
        if (!items.length) return;

        const label = `${items.length} ${items.length === 1 ? "comment" : "comments"}`;
        let bar = box.querySelector(":scope > .comments__bar");
        const justOpened = !bar;

        if (justOpened) {
            // A new set of comments arrived: cancel a hide that was still running.
            clearTimeout(closeTimers.get(box));
            box.classList.remove("is-closing");

            const count = document.createElement("span");
            const close = document.createElement("button");
            bar = document.createElement("div");
            bar.className = "comments__bar";
            close.type = "button";
            close.textContent = "Hide comments";
            close.addEventListener("click", () => hideComments(box));
            bar.append(count, close);
            box.prepend(bar);
        }
        bar.firstElementChild.textContent = label;

        items.forEach((item, index) => {
            if (item.classList.contains("comment")) return;
            const name = item.querySelector("h4");
            const avatar = document.createElement("span");
            avatar.className = "comment__avatar";
            avatar.setAttribute("aria-hidden", "true");
            avatar.textContent = name ? name.textContent.trim().charAt(0).toUpperCase() : "?";
            avatar.dataset.tone = String(index % 4);
            item.classList.add("comment");
            item.style.setProperty("--delay", `${index * 60}ms`);
            item.prepend(avatar);
        });

        if (justOpened) {
            box.scrollTop = 0;
            requestAnimationFrame(() => {
                box.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
            });
        }
    }

    function hideComments(box) {
        const card = box.parentElement;
        const button = card.querySelector(".post__button");

        const finish = () => {
            box.hidden = true;
            box.classList.remove("is-closing");
            closeTimers.delete(box);
        };

        if (reduceMotion) finish();
        else {
            box.classList.add("is-closing");
            closeTimers.set(box, setTimeout(finish, 200));
        }
        if (button) button.focus({ preventScroll: true });
    }

    function syncCommentsVisibility(box) {
        const card = box.parentElement;
        const open = !box.hidden;
        card.classList.toggle("is-open", open);

        const button = card.querySelector(".post__button");
        if (button) button.setAttribute("aria-expanded", String(open));
    }

    /* ---------------------------------------------------------------------
       One observer for everything script.js does inside the container.
       --------------------------------------------------------------------- */
    new MutationObserver((mutations) => {
        let addedCards = false;

        mutations.forEach((mutation) => {
            const target = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
            if (!target) return;

            if (mutation.type === "childList" && target === container) {
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeName !== "ARTICLE") return;
                    if (layoutBuilt) addLateCard(node);
                    else decorateCard(node);
                    addedCards = true;
                });
            } else if (target.classList.contains("post__status")) {
                syncCardStatus(target);
            } else if (target.classList.contains("post__comments")) {
                if (mutation.type === "attributes") syncCommentsVisibility(target);
                else decorateComments(target);
            }
        });

        if (addedCards) {
            buildLayout();
            syncPageState();
            showUpTo(Math.max(visibleCount, FIRST_BATCH));
        }
    }).observe(container, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"]
    });

    /* ---------------------------------------------------------------------
       7. Scroll effects
       --------------------------------------------------------------------- */
    let ticking = false;
    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            masthead.classList.toggle("is-scrolled", window.scrollY > 24);
            topButton.hidden = window.scrollY < 900;
            ticking = false;
        });
    }
    window.addEventListener("scroll", onScroll, { passive: true });

    topButton.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });

    /* ---------------------------------------------------------------------
       Start — also covers posts that were added before this file ran.
       --------------------------------------------------------------------- */
    startCounters();
    container.querySelectorAll(":scope > article").forEach(decorateCard);
    syncPageState();
    if (cards.length) {
        buildLayout();
        showUpTo(FIRST_BATCH);
    }
    onScroll();
})();