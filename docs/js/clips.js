/*
 * Choosing clips (pages/emma-kay-clips.html): for each piece, a player, the
 * list of its sections, and the sections chosen so far. Clicking a section
 * loads it into the player; the buttons add it to the choices, and optionally
 * set where in it the clip starts and ends. Each section can be chosen once.
 *
 * The choices are kept in the page's address, one parameter per clip, as the
 * section's file name with the start and end in seconds, either of which can
 * be left out:
 *
 *   ?soa=12-egyptian-art_70.2_150&soa=03-the-stone-age&ffm=segment-2__95&ffm-shape=4x3
 *
 * The end of the page shows that address, to copy and send.
 */
(function () {
    const params = new URLSearchParams(location.search);
    const box = document.querySelector('#clips-choice');
    const link = box.querySelector('input');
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

    const number = v => (v === undefined || v === '' || isNaN(v) ? null : Number(v));
    const tenths = t => Math.round(t * 10) / 10;

    function setup(el) {
        const short = el.dataset.piece === 'storyofart' ? 'soa' : 'ffm';
        const noun = el.dataset.noun;
        const video = el.querySelector('video');
        const now = el.querySelector('.clips-now');
        const message = el.querySelector('.clips-message');
        const chosenList = el.querySelector('.clips-chosen');
        const items = [...el.querySelectorAll('.clips-list button')];
        const byFile = new Map(items.map(b => [b.dataset.file, b]));
        const action = name => el.querySelector(`[data-action="${name}"]`);

        /* file name -> { start, end }, in seconds or null */
        const clips = new Map();
        for (const v of params.getAll(short)) {
            const [file, from, to] = v.split('_');
            if (byFile.has(file)) clips.set(file, { start: number(from), end: number(to) });
        }
        let shape = params.get(`${short}-shape`) || (el.dataset.shapes ? el.dataset.shapes.split(',')[0] : null);
        let loaded = null, playingClip = false;

        const name = b => (b.dataset.n ? `${noun} ${b.dataset.n}` : `the ${b.dataset.title.toLowerCase()}`) +
            (b.dataset.n && b.dataset.title !== `Segment ${b.dataset.n}` ? `, ${b.dataset.title}` : '');
        const src = (b, ext) => el.dataset.base + b.dataset.file + (shape ? `-${shape}` : '') + ext;
        const clip = () => clips.get(loaded.dataset.file);

        function seek(t) {
            if (video.readyState >= 1) video.currentTime = t;
            else video.addEventListener('loadedmetadata', () => { video.currentTime = t; }, { once: true });
        }

        function load(b, at) {
            if (loaded !== b) {
                loaded = b;
                playingClip = false;
                video.poster = src(b, '.png');
                video.src = src(b, '.mp4');
                video.setAttribute('aria-label', `${el.dataset.name}: ${b.dataset.title}`);
            }
            if (at) seek(at);
            items.forEach(i => i.toggleAttribute('aria-current', i === b));
            now.textContent = `In the player: ${name(b)} (${b.dataset.length}, starting ${b.dataset.from} into the whole piece)`;
            message.textContent = '';
            update();
        }

        /* which part of a section is chosen, e.g. "from 1:10 to 2:30 (1m 20s)" */
        function part(b) {
            const c = clips.get(b.dataset.file);
            if (c.start === null && c.end === null) return `the whole ${noun} (${b.dataset.length})`;
            if (c.end === null) return `from ${time(c.start)} to the end`;
            const from = c.start || 0;
            return `from ${time(from)} to ${time(c.end)} (${length(c.end - from)})`;
        }

        /* the chosen sections, in the piece's order */
        const chosen = () => items.filter(b => clips.has(b.dataset.file));

        function update() {
            const has = clips.has(loaded.dataset.file);
            action('add').disabled = has;
            action('add').textContent = has ? `Added` : `Add this ${noun}`;
            action('play').disabled = !has;
            action('remove').disabled = !has;
            items.forEach(i => i.classList.toggle('chosen', clips.has(i.dataset.file)));
            chosenList.replaceChildren(...chosen().map(b => {
                const li = document.createElement('li');
                li.innerHTML = '<span></span> <button type="button" data-clip="play">Play</button> <button type="button" data-clip="remove">Remove</button>';
                li.dataset.file = b.dataset.file;
                li.firstChild.textContent = `${name(b).replace(/^./, c => c.toUpperCase())}: ${part(b)}`;
                if (b === loaded) li.classList.add('loaded');
                return li;
            }));
            if (!chosenList.children.length) {
                chosenList.innerHTML = `<li class="clips-none">None yet.</li>`;
            }
            write();
        }

        function playClip(b) {
            const c = clips.get(b.dataset.file);
            load(b, c.start || 0.01);
            playingClip = true;
            video.play().catch(() => {});
        }

        function add() {
            if (!clips.has(loaded.dataset.file)) clips.set(loaded.dataset.file, { start: null, end: null });
        }

        /* a section clicked in the list plays in the player, which is scrolled into view */
        items.forEach(b => b.addEventListener('click', () => {
            load(b);
            video.play().catch(() => {});
            el.querySelector('.clips-player').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }));

        action('add').addEventListener('click', () => { add(); update(); });
        action('start').addEventListener('click', () => {
            add();
            const c = clip();
            c.start = tenths(video.currentTime);
            if (c.end !== null && c.end <= c.start) c.end = null;
            update();
        });
        action('end').addEventListener('click', () => {
            const t = tenths(video.currentTime), c = clip();
            if (c && c.start !== null && t <= c.start) {
                message.textContent = `The end has to come after the start (${time(c.start)}).`;
                return;
            }
            add();
            clip().end = t;
            message.textContent = '';
            update();
        });
        action('play').addEventListener('click', () => playClip(loaded));
        action('remove').addEventListener('click', () => { clips.delete(loaded.dataset.file); update(); });

        chosenList.addEventListener('click', e => {
            const button = e.target.closest('button[data-clip]');
            if (!button) return;
            const b = byFile.get(button.closest('li').dataset.file);
            if (button.dataset.clip === 'play') playClip(b);
            else { clips.delete(b.dataset.file); update(); }
        });

        /* "Play the clip" stops at the clip's end; scrubbing back before its start goes back to ordinary playing */
        video.addEventListener('timeupdate', () => {
            const c = clip();
            if (playingClip && c && c.end !== null && video.currentTime >= c.end) {
                video.pause();
                playingClip = false;
            }
        });
        video.addEventListener('seeking', () => {
            const c = clip();
            if (playingClip && (!c || (c.start !== null && video.currentTime < c.start - 0.5))) playingClip = false;
        });

        /* the other shape of the same section, at the same point */
        el.querySelectorAll('input[type="radio"]').forEach(r => {
            r.checked = r.value === shape;
            r.addEventListener('change', () => {
                const at = video.currentTime, playing = !video.paused, b = loaded;
                shape = r.value;
                loaded = null;
                load(b, at);
                items.forEach(i => { i.querySelector('img').src = src(i, '.png'); });
                if (playing) video.play().catch(() => {});
            });
        });
        if (shape) items.forEach(i => { i.querySelector('img').src = src(i, '.png'); });

        return {
            init() { load(chosen()[0] || items[0]); },
            params() {
                const p = chosen().map(b => {
                    const c = clips.get(b.dataset.file);
                    const times = c.start === null && c.end === null ? '' : `_${c.start ?? ''}_${c.end ?? ''}`;
                    return [short, b.dataset.file + times.replace(/_$/, '')];
                });
                if (shape && el.dataset.shapes) p.push([`${short}-shape`, shape]);
                return p;
            }
        };
    }

    /* the page's address, with the choices */
    function write() {
        const query = new URLSearchParams(pieces.flatMap(p => p.params())).toString();
        history.replaceState(null, '', location.pathname + (query ? `?${query}` : '') + location.hash);
        link.value = location.href.replace(/#.*/, '');
        copied.textContent = '';
    }

    const pieces = [...document.querySelectorAll('.clips-piece')].map(setup);
    pieces.forEach(p => p.init());

    box.querySelector('[data-action="copy"]').addEventListener('click', () => {
        link.select();
        navigator.clipboard.writeText(link.value)
            .then(() => { copied.textContent = 'Copied.'; })
            .catch(() => { copied.textContent = 'Press Ctrl+C (or ⌘C) to copy it.'; });
    });
})();
