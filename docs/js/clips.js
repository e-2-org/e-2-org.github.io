/*
 * Choosing clips (pages/emma-kay-clips.html): for each piece, a player and the
 * list of its sections. Clicking a section loads it into the player; the
 * buttons choose it, and optionally set where in it the clip starts and ends.
 * The choice is kept in the page's address (?soa=12-romanesque-art&soa-from=70.2
 * &soa-to=150) and written out as text, to copy or email, at the end of the page.
 */
(function () {
    const pieces = [...document.querySelectorAll('.clips-piece')].map(setup);
    const box = document.querySelector('#clips-choice');
    const text = box.querySelector('textarea');
    const email = box.querySelector('.clips-email');
    const copied = box.querySelector('.clips-copied');

    /* seconds as h:mm:ss or m:ss */
    function time(t) {
        t = Math.round(t);
        const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0');
        return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
    }

    /* seconds as "1m 20s" */
    function length(t) {
        t = Math.round(t);
        const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
        return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
    }

    function setup(el) {
        const short = el.dataset.piece === 'storyofart' ? 'soa' : 'ffm';
        const noun = el.dataset.noun;
        const video = el.querySelector('video');
        const now = el.querySelector('.clips-now');
        const chosenText = el.querySelector('.clips-chosen');
        const items = [...el.querySelectorAll('.clips-list button')];
        const action = name => el.querySelector(`[data-action="${name}"]`);
        const params = new URLSearchParams(location.search);
        const number = v => (v === null || v === '' || isNaN(v) ? null : Number(v));
        const state = {
            chosen: items.find(b => b.dataset.file === params.get(short)) || null,
            start: number(params.get(`${short}-from`)),
            end: number(params.get(`${short}-to`)),
            shape: params.get(`${short}-shape`) || (el.dataset.shapes ? el.dataset.shapes.split(',')[0] : null)
        };
        let loaded = null, playingClip = false;

        const name = b => (b.dataset.n ? `${noun} ${b.dataset.n}` : `the ${b.dataset.title.toLowerCase()}`) +
            (b.dataset.n && b.dataset.title !== `Segment ${b.dataset.n}` ? `, ${b.dataset.title}` : '');
        const src = (b, ext) => el.dataset.base + b.dataset.file + (state.shape ? `-${state.shape}` : '') + ext;

        function seek(t) {
            if (video.readyState >= 1) video.currentTime = t;
            else video.addEventListener('loadedmetadata', () => { video.currentTime = t; }, { once: true });
        }

        function load(b, at) {
            if (loaded !== b) {
                loaded = b;
                video.poster = src(b, '.png');
                video.src = src(b, '.mp4');
                video.setAttribute('aria-label', `${el.dataset.name}: ${b.dataset.title}`);
            }
            if (at) seek(at);
            items.forEach(i => i.toggleAttribute('aria-current', i === b));
            const n = name(b);
            now.textContent = `In the player: ${n} (${b.dataset.length}, starting ${b.dataset.from} into the whole piece)`;
            update();
        }

        function update() {
            const c = state.chosen;
            items.forEach(i => i.classList.toggle('chosen', i === c));
            if (!c) chosenText.textContent = `No ${noun} chosen yet.`;
            else chosenText.textContent = `Chosen: ${summary()}.`;
            action('play').disabled = !c;
            action('clear').disabled = !c;
            write();
        }

        /* e.g. "section 12, Romanesque Art, from 1:10 to 2:30 of the section (1m 20s)" */
        function summary() {
            const c = state.chosen;
            if (!c) return null;
            let s = name(c) + (state.shape ? ` (${state.shape.replace('x', ':')})` : '');
            if (state.start === null && state.end === null) s += `, the whole ${noun} (${c.dataset.length})`;
            else if (state.end === null) s += `, from ${time(state.start)} to the end of the ${noun}`;
            else {
                const from = state.start || 0;
                s += `, from ${time(from)} to ${time(state.end)} of the ${noun} (${length(state.end - from)})`;
            }
            return s;
        }

        /* the loaded section becomes the chosen one, if it isn't already */
        function chooseLoaded() {
            if (state.chosen !== loaded) {
                state.chosen = loaded;
                state.start = state.end = null;
            }
        }

        items.forEach(b => b.addEventListener('click', () => { load(b); video.play().catch(() => {}); }));

        action('choose').addEventListener('click', () => {
            state.chosen = loaded;
            state.start = state.end = null;
            update();
        });
        action('start').addEventListener('click', () => {
            chooseLoaded();
            state.start = Math.round(video.currentTime * 10) / 10;
            if (state.end !== null && state.end <= state.start) state.end = null;
            update();
        });
        action('end').addEventListener('click', () => {
            const t = Math.round(video.currentTime * 10) / 10;
            if (state.chosen === loaded && state.start !== null && t <= state.start) {
                chosenText.textContent = `The end has to come after the start (${time(state.start)}).`;
                return;
            }
            chooseLoaded();
            state.end = t;
            update();
        });
        action('play').addEventListener('click', () => {
            load(state.chosen, state.start || 0.01);
            playingClip = true;
            video.play().catch(() => {});
        });
        action('clear').addEventListener('click', () => {
            state.chosen = null;
            state.start = state.end = null;
            update();
        });

        /* "Play the clip" stops at the clip's end */
        video.addEventListener('timeupdate', () => {
            if (playingClip && state.end !== null && loaded === state.chosen && video.currentTime >= state.end) {
                video.pause();
                playingClip = false;
            }
        });
        video.addEventListener('seeking', () => {
            if (playingClip && state.start !== null && video.currentTime < state.start - 0.5) playingClip = false;
        });

        /* the other shape of the same section, at the same point */
        el.querySelectorAll('input[type="radio"]').forEach(r => {
            r.checked = r.value === state.shape;
            r.addEventListener('change', () => {
                const at = video.currentTime, playing = !video.paused;
                state.shape = r.value;
                const b = loaded;
                loaded = null;
                load(b, at);
                items.forEach(i => { i.querySelector('img').src = src(i, '.png'); });
                if (playing) video.play().catch(() => {});
            });
        });
        if (state.shape) items.forEach(i => { i.querySelector('img').src = src(i, '.png'); });

        return {
            short, el, state, summary, init() { load(state.chosen || items[0]); },
            url() {
                if (!state.chosen) return [];
                const p = [[short, state.chosen.dataset.file]];
                if (state.shape && el.dataset.shapes) p.push([`${short}-shape`, state.shape]);
                if (state.start !== null) p.push([`${short}-from`, state.start]);
                if (state.end !== null) p.push([`${short}-to`, state.end]);
                return p;
            },
            file() { return state.chosen ? src(state.chosen, '.mp4') : null; }
        };
    }

    /* the choice as text, the page's address, and the email link */
    function write() {
        if (!pieces.length || !box) return;
        const params = new URLSearchParams(pieces.flatMap(p => p.url()));
        const query = params.toString();
        history.replaceState(null, '', location.pathname + (query ? `?${query}` : '') + location.hash);
        const lines = pieces.map(p => {
            const s = p.summary();
            return s ? `${p.el.dataset.name}: ${s}\n${p.file()}` : `${p.el.dataset.name}: nothing chosen yet`;
        });
        lines.push(`This choice on the page:\n${location.href.replace(/#.*/, '')}`);
        text.value = lines.join('\n\n');
        email.href = 'mailto:?subject=' + encodeURIComponent('Clips for the e-2 site') + '&body=' + encodeURIComponent(text.value);
        copied.textContent = '';
    }

    pieces.forEach(p => p.init());

    box.querySelector('[data-action="copy"]').addEventListener('click', () => {
        text.select();
        navigator.clipboard.writeText(text.value)
            .then(() => { copied.textContent = 'Copied.'; })
            .catch(() => { copied.textContent = 'Select the text and copy it.'; });
    });
})();
