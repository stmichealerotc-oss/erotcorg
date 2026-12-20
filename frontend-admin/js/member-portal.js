const MEMBER_PORTAL_TABS = [
    'home', 'profile', 'card', 'giving', 'tasks', 'activity',
    'announcements', 'calendar', 'kids', 'settings',
];
const MEMBER_PORTAL_TAB_LABELS = {
    home: 'Home',
    profile: 'My profile',
    card: 'Member card',
    giving: 'My giving',
    tasks: 'To-do list',
    activity: 'Activity',
    announcements: 'Announcements',
    calendar: 'Calendar',
    kids: 'Kids program',
    settings: 'Settings',
};
const MEMBER_PORTAL_MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];
const KIDS_PROGRAM_SECTIONS = [
    ['theme', 'Theme'],
    ['verse', 'Memory Verse'],
    ['bibleStudy', 'Bible Study'],
    ['reflection', 'Reflection'],
    ['questions', 'Questions'],
    ['prayer', 'Prayer'],
    ['mezmur', 'Mezmur'],
    ['liturgy', 'Divine Liturgy'],
];
const ERITREAN_MONTHS = [
    'Meskerem', 'Tikimt', 'Hidar', 'Tahsas', 'Tir', 'Yekatit', 'Megabit',
    'Miyazya', 'Genbot', 'Sene', 'Hamle', 'Nehasse', 'Pagumien',
];
const MOVABLE_FEAST_GAPS = [
    { name: 'ነነዌ Nenewie', gap: 0, type: 'feast' },
    { name: 'ዓብይ ጾም Abiy Tsom', gap: 14, type: 'fast' },
    { name: 'ደብረ ዘይት Debre Zeyt', gap: 27, type: 'feast' },
    { name: 'ሆሣዕና Hosaena', gap: 21, type: 'feast' },
    { name: 'ዓርቢ ስቅለት Good Friday', gap: 5, type: 'feast' },
    { name: 'ትንሳኤ Fasika', gap: 2, type: 'feast' },
    { name: 'ርክበ ካህናት Priests Meeting', gap: 24, type: 'feast' },
    { name: 'ዕርገት Erget', gap: 15, type: 'feast' },
    { name: 'በዓለ መንፈስ ቅዱስ Pentecost', gap: 10, type: 'feast' },
    { name: 'ጾመ ሰነ Tsome Sene', gap: 1, type: 'fast' },
    { name: 'ጾመ ድህነት Tsome Dihnet', gap: 2, type: 'fast' },
];
const FIXED_ERITREAN_FEASTS = [
    { name: 'ቅ. ዮውሃንስ St. John', month: 0, day: 1 },
    { name: 'መስቀል Meskel', month: 0, day: 17 },
    { name: 'ቅ. ሚካኤል St. Michael', month: 2, day: 12 },
    { name: 'ልደት Lideta (Christmas)', month: 3, day: 29 },
    { name: 'ጥምቀት Timket', month: 4, day: 11 },
    { name: 'ትስብእት Tsbiet', month: 6, day: 29 },
    { name: 'ግዝረት Gzret', month: 4, day: 6 },
    { name: 'ቃና ዘገሊላ Kana', month: 4, day: 12 },
    { name: 'ባዓታ Beata', month: 3, day: 3 },
    { name: 'ዐስተርእዮ Astereyo', month: 4, day: 21 },
    { name: 'ለደታ Ldeta', month: 8, day: 1 },
];

function isGregorianLeap(year) {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function ethiopianNewYearUtc(ethiopianYear) {
    const gregorianYear = ethiopianYear + 7;
    return new Date(Date.UTC(gregorianYear, 8, isGregorianLeap(gregorianYear + 1) ? 12 : 11));
}

function ethiopianMonthLength(monthIndex, year) {
    if (monthIndex !== 12) return 30;
    if (year % 128 === 0) return 7;
    return year % 4 === 3 ? 6 : 5;
}

function ethiopianToGregorian(ethiopianYear, monthIndex, day) {
    const date = ethiopianNewYearUtc(ethiopianYear);
    for (let month = 0; month < monthIndex; month++) {
        date.setUTCDate(date.getUTCDate() + ethiopianMonthLength(month, ethiopianYear));
    }
    date.setUTCDate(date.getUTCDate() + day - 1);
    return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function addEthiopianDays(year, monthIndex, day, days) {
    let remaining = days;
    while (remaining > 0) {
        const remainingInMonth = ethiopianMonthLength(monthIndex, year) - day;
        if (remaining <= remainingInMonth) {
            day += remaining;
            remaining = 0;
        } else {
            remaining -= remainingInMonth + 1;
            day = 1;
            monthIndex += 1;
            if (monthIndex > 12) {
                monthIndex = 0;
                year += 1;
            }
        }
    }
    return { year, monthIndex, day };
}

function calculateEthiopianEasterStart(year) {
    const remainder = (5500 + year) % 532;
    const menber = remainder % 19;
    const abektie = ((menber - 1) * 11 % 30 + 30) % 30;
    const metke = 30 - abektie;
    const metkeMonth = metke >= 15 ? 0 : 1;
    const metkeDate = ethiopianToGregorian(year, metkeMonth, metke);
    const weekdayAssignment = [7, 6, 5, 4, 3, 2, 8][metkeDate.getDay()];
    const monthIndex = metke >= 15 ? 4 : 5;
    let day = metke + weekdayAssignment;
    let nenewieMonth = monthIndex;
    if (day > 30) {
        day -= 30;
        nenewieMonth += 1;
    }
    return { monthIndex: nenewieMonth, day };
}

function getEthiopianEvents(year) {
    const events = {};
    const add = (monthIndex, day, name, type) => {
        const key = `${monthIndex}-${day}`;
        (events[key] ||= []).push({ name, type });
    };
    FIXED_ERITREAN_FEASTS.forEach(feast => add(feast.month, feast.day, feast.name, 'holiday'));
    const nenewie = calculateEthiopianEasterStart(year);
    let offset = 0;
    MOVABLE_FEAST_GAPS.forEach(feast => {
        offset += feast.gap;
        const date = addEthiopianDays(year, nenewie.monthIndex, nenewie.day, offset);
        add(date.monthIndex, date.day, feast.name, feast.type === 'fast' ? 'fast' : 'holiday');
    });
    return events;
}

function escapeMemberPortalText(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[character]);
}

class MemberPortal {
    constructor(root) {
        this.root = root;
        this.content = root.querySelector('#member-portal-content');
        this.feedback = root.querySelector('#member-portal-feedback');
        this.activeTab = 'home';
        this.mobileMenuOpen = false;
        this.member = null;
        this.transactions = [];
        this.notifications = [];
        this.publicAnnouncements = [];
        this.announcementsUpdatedAt = null;
        this.refreshingAnnouncements = false;
        this.titheStatus = null;
        this.memberCard = null;
        this.notificationSettings = {
            paymentReminders: true,
            eventAnnouncements: true,
            prayerRequests: true,
        };
        this.todayKidsProgram = null;
        this.kidsProgram = null;
        this.kidsMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        this.selectedKidsWeek = Math.min(Math.ceil(new Date().getDate() / 7), 4);
        this.calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        this.selectedCalendarDate = new Date();
        this.calendarEventCache = new Map();
        this.announcementFilter = 'all';
        this.savingSetting = '';
        this.showGivingActions = false;
        this.showStatementOptions = false;
        this.statementYear = new Date().getFullYear();
        this.errors = {};
        this.loading = false;
        this.onClick = this.onClick.bind(this);
        this.onChange = this.onChange.bind(this);
    }

    async init() {
        this.root.addEventListener('click', this.onClick);
        this.root.addEventListener('change', this.onChange);
        await this.load();
    }

    async request(path, options = {}) {
        const token = window.authSystem?.getToken();
        if (!token) throw new Error('Your session has expired. Please sign in again.');

        const response = await fetch(`${window.Config.getApiBaseUrl()}${path}`, {
            ...options,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(options.body ? { 'Content-Type': 'application/json' } : {}),
                ...options.headers,
            },
        });

        if (!response.ok) {
            let message = `Request failed (${response.status}).`;
            try {
                const data = await response.json();
                message = data.error || data.message || message;
            } catch (error) {
                console.error('Could not read member portal API error:', error);
            }
            throw new Error(message);
        }
        return response;
    }

    async load() {
        if (this.loading) return;
        this.loading = true;
        this.feedback.hidden = true;
        this.content.innerHTML = '<div class="member-portal-loading">Loading your member account…</div>';

        try {
            const profileResponse = await this.request('/members/me');
            const profileData = await profileResponse.json();
            if (!profileData.member?._id) {
                throw new Error('Your login is not linked to a member profile. Please contact the church office.');
            }
            this.member = profileData.member;
            this.updateHeaderIdentity();

            const now = new Date();
            const [givingResult, titheResult, notificationsResult, publicResult, cardResult, settingsResult, kidsResult] = await Promise.allSettled([
                this.request('/members/me/giving').then(response => response.json()),
                this.request(`/member-contributions/member/${encodeURIComponent(this.member._id)}/tithe-status`)
                    .then(response => response.json()),
                this.request('/notifications/mine?limit=50').then(response => response.json()),
                this.request('/announcements?limit=50').then(response => response.json()),
                this.request('/members/me/card').then(response => response.json()),
                this.request('/members/me/notification-settings').then(response => response.json()),
                fetch(`${window.Config.getApiBaseUrl()}/kids-program/${now.getFullYear()}/${now.getMonth() + 1}`)
                    .then(async response => {
                        if (!response.ok) throw new Error(`Could not load kids program (${response.status}).`);
                        return response.json();
                    }),
            ]);

            this.errors = {};
            if (givingResult.status === 'fulfilled') {
                this.transactions = Array.isArray(givingResult.value.transactions)
                    ? givingResult.value.transactions
                    : [];
                this.givingEntries = this.transactions.filter(transaction => transaction.type === 'income');
            } else {
                this.transactions = [];
                this.givingEntries = [];
                this.errors.giving = givingResult.reason.message || 'Could not load your giving history.';
                console.error('Member portal giving load failed:', givingResult.reason);
            }

            if (titheResult.status === 'fulfilled') {
                this.titheStatus = titheResult.value.titheStatus || null;
            } else {
                this.titheStatus = null;
                this.errors.tithe = titheResult.reason.message || 'Could not load your tithe status.';
                console.error('Member portal tithe status load failed:', titheResult.reason);
            }

            if (notificationsResult.status === 'fulfilled') {
                this.notifications = Array.isArray(notificationsResult.value.notifications)
                    ? notificationsResult.value.notifications
                    : [];
            } else {
                this.notifications = [];
                this.errors.notifications = notificationsResult.reason.message || 'Could not load member notifications.';
                console.error('Member portal announcements load failed:', notificationsResult.reason);
            }

            if (publicResult.status === 'fulfilled') {
                this.publicAnnouncements = Array.isArray(publicResult.value.announcements)
                    ? publicResult.value.announcements.map(announcement => ({ ...announcement, type: 'announcement', source: 'website' }))
                    : [];
            } else {
                this.publicAnnouncements = [];
                this.errors.publicAnnouncements = publicResult.reason.message || 'Could not load church announcements.';
                console.error('Public announcements load failed:', publicResult.reason);
            }
            this.announcementsUpdatedAt = new Date();

            if (cardResult.status === 'fulfilled') {
                this.memberCard = cardResult.value.card || null;
            } else {
                this.memberCard = null;
                console.error('Member card QR load failed:', cardResult.reason);
            }

            if (settingsResult.status === 'fulfilled') {
                this.notificationSettings = {
                    paymentReminders: settingsResult.value.settings?.paymentReminders !== false,
                    eventAnnouncements: settingsResult.value.settings?.eventAnnouncements !== false,
                    prayerRequests: settingsResult.value.settings?.prayerRequests !== false,
                };
            } else {
                this.errors.settings = settingsResult.reason.message || 'Could not load notification preferences.';
                console.error('Member settings load failed:', settingsResult.reason);
            }

            if (kidsResult.status === 'fulfilled' && kidsResult.value.success) {
                this.kidsProgram = kidsResult.value.data || null;
                this.todayKidsProgram = this.kidsProgram?.weeks?.find(week => week.week === this.selectedKidsWeek) || null;
            } else if (kidsResult.status === 'rejected') {
                this.errors.kids = kidsResult.reason.message || 'Could not load the kids program.';
                console.error('Kids program load failed:', kidsResult.reason);
            }

            this.render();
        } catch (error) {
            console.error('Member portal profile load failed:', error);
            this.content.innerHTML = `
                <section class="member-portal-card">
                    <h2>Member account unavailable</h2>
                    <p>${escapeMemberPortalText(error.message || 'Could not load your member profile.')}</p>
                    <button class="member-portal-button" type="button" data-member-action="refresh">Try again</button>
                </section>`;
        } finally {
            this.loading = false;
        }
    }

    render() {
        const renderers = {
            home: () => this.renderHome(),
            profile: () => this.renderProfile(),
            card: () => this.renderMemberCard(),
            giving: () => this.renderGiving(),
            tithe: () => this.renderTithe(),
            tasks: () => this.renderTasks(),
            activity: () => this.renderActivity(),
            announcements: () => this.renderAnnouncements(),
            calendar: () => this.renderCalendar(),
            kids: () => this.renderKidsProgram(),
            settings: () => this.renderSettings(),
        };
        this.content.innerHTML = renderers[this.activeTab]();
        this.root.querySelectorAll('[data-member-tab]').forEach(button => {
            const active = button.dataset.memberTab === this.activeTab;
            button.classList.toggle('active', active);
            button.setAttribute('aria-current', active ? 'page' : 'false');
        });
        this.updateMobileMenu();
    }

    updateHeaderIdentity() {
        const name = `${this.member.firstName || ''} ${this.member.lastName || ''}`.trim() || 'Church member';
        const initials = name.split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
        const avatar = this.root.querySelector('#member-portal-avatar');
        const headerName = this.root.querySelector('#member-portal-header-name');
        const details = this.root.querySelector('#member-portal-header-details');
        const menuName = this.root.querySelector('#member-portal-menu-name');
        const menuDetails = this.root.querySelector('#member-portal-menu-details');
        const menuSummary = this.root.querySelector('.member-portal-avatar-summary');
        if (avatar) {
            avatar.textContent = initials || 'M';
            avatar.setAttribute('aria-label', `Avatar for ${name}`);
        }
        if (headerName) headerName.textContent = name;
        if (menuName) menuName.textContent = name;
        if (details) {
            const memberId = this.member.memberNumber || this.member.displayId;
            details.textContent = memberId
                ? `Member ID · ${memberId}`
                : 'Member account';
            if (menuDetails) menuDetails.textContent = details.textContent;
        }
        if (menuSummary) menuSummary.setAttribute('aria-label', `Account options for ${name}`);
    }

    updateMobileMenu() {
        const nav = this.root.querySelector('.member-portal-tabs');
        const toggle = this.root.querySelector('.member-portal-mobile-menu-toggle');
        if (!nav || !toggle) return;
        nav.classList.toggle('is-open', this.mobileMenuOpen);
        toggle.setAttribute('aria-expanded', this.mobileMenuOpen ? 'true' : 'false');
        toggle.setAttribute('aria-label', `${this.mobileMenuOpen ? 'Close' : 'Open'} member navigation`);
        toggle.querySelector('.member-portal-current-page').textContent = MEMBER_PORTAL_TAB_LABELS[this.activeTab];
        toggle.querySelector('.member-portal-menu-chevron').textContent = this.mobileMenuOpen ? '⌃' : '⌄';
    }

    renderHome() {
        const now = new Date();
        const monthGiving = this.givingEntries.filter(transaction => {
            const date = new Date(transaction.date);
            return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
        });
        const yearGiving = this.givingEntries.filter(transaction => new Date(transaction.date).getFullYear() === now.getFullYear());
        const monthTotal = monthGiving.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        const yearTotal = yearGiving.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        const status = this.titheStatus?.status || 'unknown';
        const overdueCount = this.titheStatus?.overdueCount || 0;
        const statusLabel = status === 'overdue'
            ? `${overdueCount} month${overdueCount === 1 ? '' : 's'} unpaid`
            : status === 'paid-in-advance'
                ? 'Paid in advance'
                : status === 'paid'
                    ? 'Up to date'
                    : status === 'not-paid'
                        ? 'No tithe recorded this month'
                        : 'Status unavailable';
        const statusClass = status === 'overdue' ? 'overdue' : status === 'not-paid' ? 'not-paid' : status === 'paid-in-advance' ? 'paid-in-advance' : '';
        const eritreanDate = this.formatEritreanDate(now);
        const fastingEvent = this.getGregorianFast(now);
        const calendarFeast = this.getGregorianFeast(now);
        const pendingMonths = this.getUnpaidMonths();
        const recentActivity = [...this.transactions]
            .sort((a, b) => new Date(b.date) - new Date(a.date))
            .slice(0, 3);

        return `
            <div class="member-portal-grid">
                <section class="member-portal-card">
                            <h3>Membership status</h3>
                    <p><span class="member-portal-status">${escapeMemberPortalText(this.member.status || 'active')}</span></p>
                    <p>${escapeMemberPortalText(this.member.memberNumber || this.member.displayId || 'Member number unavailable')}</p>
                    <p class="member-portal-home-tithe"><span>Tithe</span><span class="member-portal-status ${statusClass}">${escapeMemberPortalText(statusLabel)}</span></p>
                </section>
                <section class="member-portal-card">
                            <h3>This month’s giving</h3>
                            <p class="member-portal-stat">${this.formatCurrency(monthTotal)}</p>
                            <p class="member-portal-muted">${monthGiving.length} recorded contribution${monthGiving.length === 1 ? '' : 's'}</p>
                </section>
                <section class="member-portal-card">
                            <h3>Year to date (${now.getFullYear()})</h3>
                            <p class="member-portal-stat">${this.formatCurrency(yearTotal)}</p>
                            <p class="member-portal-muted">${yearGiving.length} recorded contribution${yearGiving.length === 1 ? '' : 's'}</p>
                </section>
            </div>
            ${this.errors.tithe ? `<div class="member-portal-feedback-inline">${escapeMemberPortalText(this.errors.tithe)}</div>` : ''}
            <section class="member-portal-card">
                        <div class="member-portal-section-heading"><div><h2>Today</h2><p class="member-portal-muted">${escapeMemberPortalText(now.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</p></div><button class="member-portal-link" data-member-tab="calendar">Open calendar →</button></div>
                        <div class="member-portal-grid member-portal-grid-small">
                            <p><strong>Gregorian:</strong> ${escapeMemberPortalText(now.toLocaleDateString('en-AU'))}</p>
                            <p><strong>Eritrean:</strong> ${escapeMemberPortalText(eritreanDate)}</p>
                            <p><strong>ትግርኛ:</strong> ${escapeMemberPortalText(this.formatEritreanDate(now, true))}</p>
                            <p><strong>Day:</strong> ${escapeMemberPortalText(now.toLocaleDateString('en-US', { weekday: 'long' }))}</p>
                            ${fastingEvent ? `<p class="member-portal-highlight">🙏 ${escapeMemberPortalText(fastingEvent)}</p>` : ''}
                            ${calendarFeast ? `<p class="member-portal-highlight">🎉 ${escapeMemberPortalText(calendarFeast)}</p>` : ''}
                        </div>
            </section>
            ${this.todayKidsProgram ? `
                        <section class="member-portal-card">
                            <div class="member-portal-section-heading"><div><h2>🌄 This week’s Kids Program</h2><p class="member-portal-muted">Week ${this.todayKidsProgram.week}</p></div><button class="member-portal-link" data-member-tab="kids">View full program →</button></div>
                            <h3>${escapeMemberPortalText(this.todayKidsProgram.theme || 'Weekly program')}</h3>
                            ${this.todayKidsProgram.memoryVerse ? `<p>${escapeMemberPortalText(this.todayKidsProgram.memoryVerse)}</p>` : ''}
                        </section>` : ''}
            <section class="member-portal-card">
                        <h2>Quick actions</h2>
                        <div class="member-portal-quick-actions">
                            ${[['card','🪪','Member card'],['giving','💰','Giving history'],['calendar','📅','Calendar'],['tasks','✓','To-do list'],['announcements','📢','Announcements']].map(([tab, icon, label]) => `<button class="member-portal-quick-action" data-member-tab="${tab}"><span>${icon}</span>${label}</button>`).join('')}
                        </div>
            </section>
            ${pendingMonths.length ? `
                        <section class="member-portal-card">
                            <div class="member-portal-section-heading"><h2>⚠️ Pending tasks</h2><button class="member-portal-link" data-member-tab="tasks">View all →</button></div>
                            ${pendingMonths.slice(0, 3).map(month => `<div class="member-portal-task">${this.isCurrentMonth(month.month) ? 'Monthly contribution due' : 'Overdue'}: ${escapeMemberPortalText(month.monthLabel)}</div>`).join('')}
                            ${pendingMonths.length > 3 ? `<p class="member-portal-muted">+${pendingMonths.length - 3} more tasks</p>` : ''}
                        </section>` : ''}
            <section class="member-portal-card">
                        <div class="member-portal-section-heading"><h2>Recent activity</h2><button class="member-portal-link" data-member-tab="activity">View all →</button></div>
                        ${recentActivity.length ? recentActivity.map(transaction => `<div class="member-portal-row"><div class="member-portal-row-main"><strong>${transaction.type === 'income' ? '💰' : '💳'} ${escapeMemberPortalText(transaction.type === 'income' ? `${transaction.category || 'Giving'}: ${transaction.description || ''}` : transaction.description || 'Account activity')}</strong><p class="member-portal-muted">${this.formatDate(transaction.date)}</p></div>${transaction.type === 'income' ? `<strong>${this.formatCurrency(transaction.amount)}</strong>` : ''}</div>`).join('') : '<p class="member-portal-empty">No recent activity.</p>'}
            </section>`;
    }

    renderProfile() {
        const fields = [
            ['First name', this.member.firstName],
            ['Last name', this.member.lastName],
            ['Email', this.member.email],
            ['Phone', this.member.phone],
            ['Address', this.member.address],
            ['Date of birth', this.formatDate(this.member.dob)],
            ['Member number', this.member.memberNumber || this.member.displayId],
            ['Membership status', this.member.status],
            ['Join date', this.formatDate(this.member.joinDate)],
            ['Emergency contact', this.member.emergencyContactName],
            ['Emergency contact phone', this.member.emergencyContactPhone],
        ];
        return `
            <section class="member-portal-card">
                <h2>My profile</h2>
                <p class="member-portal-muted">Your profile details are read-only here. Contact the church office to request a correction.</p>
                <dl class="member-portal-details">
                    ${fields.map(([label, value]) => `
                        <div class="member-portal-detail">
                            <dt>${escapeMemberPortalText(label)}</dt>
                            <dd>${escapeMemberPortalText(value || 'Not provided')}</dd>
                        </div>`).join('')}
                </dl>
            </section>`;
    }

    renderMemberCard() {
        const name = `${this.member.firstName || ''} ${this.member.lastName || ''}`.trim();
        return `
            <section>
                <div class="member-portal-card member-portal-member-card" id="member-print-card">
                    <div class="member-portal-card-brand"><span class="member-portal-church-icon">⛪</span><div><strong>St Michael EOTC</strong><small>Member Card</small></div></div>
                    <div class="member-portal-card-body">
                        <div>
                            <h2>${escapeMemberPortalText(name || 'Member')}</h2>
                            <p>Member ID: ${escapeMemberPortalText(this.member.displayId || this.member.memberNumber || this.member._id)}</p>
                            ${this.member.phone ? `<p>${escapeMemberPortalText(this.member.phone)}</p>` : ''}
                            <p>${escapeMemberPortalText(this.member.status || 'active').toUpperCase()} MEMBER</p>
                        </div>
                        ${this.memberCard?.qrCode ? `<img class="member-portal-qr" src="${escapeMemberPortalText(this.memberCard.qrCode)}" alt="Member identification QR code">` : '<div class="member-portal-qr-placeholder">QR unavailable</div>'}
                    </div>
                    <div class="member-portal-card-footer">Joondanna WA · erotc.org</div>
                </div>
                <div class="member-portal-card-actions">
                    <button class="member-portal-button" type="button" data-member-action="print-card">Print / Save business card</button>
                    <p class="member-portal-muted">Prints at 3.5 x 2 inches or save as PDF.</p>
                </div>
            </section>`;
    }

    renderGiving() {
        if (this.errors.giving) {
            return `<section class="member-portal-card"><h2>My giving</h2><p>${escapeMemberPortalText(this.errors.giving)}</p><button class="member-portal-button" type="button" data-member-action="refresh">Try again</button></section>`;
        }

        const currentYear = new Date().getFullYear();
        const years = Array.from({ length: 10 }, (_, index) => currentYear - index);
        const total = this.givingEntries.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        const currentYearGiving = this.givingEntries.filter(transaction => new Date(transaction.date).getFullYear() === new Date().getFullYear());
        const yearTotal = currentYearGiving.reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
        const sortedTransactions = [...this.givingEntries].sort((a, b) => new Date(b.date) - new Date(a.date));
        return `
            <div class="member-portal-giving-page">
                <section class="member-portal-card member-portal-giving-summary">
                    <h2>My Giving</h2>
                    <div class="member-portal-giving-totals">
                        <div><span class="member-portal-muted">All time</span><p class="member-portal-stat">${this.formatCurrency(total)}</p></div>
                        <div><span class="member-portal-muted">This year</span><p class="member-portal-stat">${this.formatCurrency(yearTotal)}</p></div>
                    </div>
                </section>
                <section class="member-portal-card member-portal-actions">
                    <button class="member-portal-action-heading" type="button" data-member-action="toggle-giving-actions" aria-expanded="${this.showGivingActions ? 'true' : 'false'}">More actions <span>${this.showGivingActions ? '▲' : '▼'}</span></button>
                    ${this.showGivingActions ? `<button class="member-portal-action-item" type="button" data-member-action="toggle-statement">Giving statement <span>${this.showStatementOptions ? '▲' : '▼'}</span></button>
                    ${this.showStatementOptions ? `<div class="member-portal-statement-options"><p class="member-portal-muted">Choose a year for a summary of your recorded giving. This statement is not a tax receipt.</p><div class="member-portal-toolbar"><label for="member-statement-year">Year</label><select id="member-statement-year">${years.map(year => `<option value="${year}" ${year === this.statementYear ? 'selected' : ''}>${year}</option>`).join('')}</select><button class="member-portal-button" type="button" data-member-action="statement">Download statement</button></div></div>` : ''}` : ''}
                </section>
                <section class="member-portal-card member-portal-giving-history">
                    <h2>Giving history</h2>
                    ${sortedTransactions.length ? sortedTransactions.map(transaction => `
                        <div class="member-portal-row member-portal-giving-row">
                            <div class="member-portal-row-main">
                                <strong>${escapeMemberPortalText(transaction.category || 'Contribution')}</strong>
                                <p>${escapeMemberPortalText(transaction.description || 'Contribution')} · ${this.formatDate(transaction.date)}</p>
                            </div>
                            <div class="member-portal-giving-actions">
                                <strong>${this.formatCurrency(transaction.amount)}</strong>
                                <button class="member-portal-button" type="button" data-member-action="receipt" data-transaction-id="${escapeMemberPortalText(transaction._id)}">Receipt</button>
                            </div>
                        </div>`).join('') : '<p class="member-portal-empty">No contributions are recorded yet.</p>'}
                </section>
            </div>`;
    }

    renderTithe() {
        if (this.errors.tithe) {
            return `<section class="member-portal-card"><h2>Tithe &amp; tasks</h2><p>${escapeMemberPortalText(this.errors.tithe)}</p><button class="member-portal-button" type="button" data-member-action="refresh">Try again</button></section>`;
        }

        const status = this.titheStatus?.status || 'unknown';
        const overdueMonths = Array.isArray(this.titheStatus?.paymentHistory)
            ? this.titheStatus.paymentHistory.filter(month => !month.paid)
            : [];
        const advanceMonths = Array.isArray(this.titheStatus?.advanceMonths)
            ? this.titheStatus.advanceMonths
            : [];
        return `
            <section class="member-portal-card">
                <h2>Tithe status</h2>
                <p><span class="member-portal-status ${status === 'overdue' ? 'overdue' : status === 'not-paid' ? 'not-paid' : status === 'paid-in-advance' ? 'paid-in-advance' : ''}">${escapeMemberPortalText(status.replace('-', ' '))}</span></p>
                ${status === 'overdue' ? `<p>${overdueMonths.length} unpaid month${overdueMonths.length === 1 ? '' : 's'} shown below.</p>` : ''}
                ${status === 'paid-in-advance' ? `<p>Advance payments: ${advanceMonths.map(escapeMemberPortalText).join(', ') || 'Recorded'}</p>` : ''}
                ${this.titheStatus?.lastPayment?.date ? `<p class="member-portal-muted">Last payment: ${this.formatDate(this.titheStatus.lastPayment.date)}</p>` : ''}
            </section>
            <section class="member-portal-card">
                <h2>Unpaid months</h2>
                ${overdueMonths.length
                    ? overdueMonths.map(month => `<div class="member-portal-task">Overdue: ${escapeMemberPortalText(month.monthLabel)}</div>`).join('')
                    : '<p class="member-portal-empty">No unpaid months are listed.</p>'}
            </section>`;
    }

    renderTasks() {
        const unpaidMonths = this.getUnpaidMonths();
        const paidMonths = Array.isArray(this.titheStatus?.paymentHistory)
            ? this.titheStatus.paymentHistory.filter(month => month.paid)
            : [];
        return `
            <section class="member-portal-card">
                <h2>To-Do List</h2>
                <p class="member-portal-muted">Monthly tithe items from your current payment history.</p>
                ${unpaidMonths.length
                    ? unpaidMonths.map(month => `<div class="member-portal-task member-portal-task-overdue"><span>${this.isCurrentMonth(month.month) ? '🗓 Monthly contribution' : '⚠️ Overdue'}: ${escapeMemberPortalText(month.monthLabel)}</span><strong>Due ${this.formatDate(month.dueDate)}</strong></div>`).join('')
                    : '<p class="member-portal-empty">You have no unpaid months in this status window.</p>'}
            </section>
            <section class="member-portal-card">
                <h2>Completed</h2>
                ${paidMonths.length
                    ? paidMonths.map(month => `<div class="member-portal-task"><span>✅ ${escapeMemberPortalText(month.monthLabel)}</span><span class="member-portal-muted">${month.date ? this.formatDate(month.date) : 'Paid'}</span></div>`).join('')
                    : '<p class="member-portal-empty">No completed months in this status window.</p>'}
            </section>`;
    }

    renderActivity() {
        const activity = [...this.transactions].sort((a, b) => new Date(b.date) - new Date(a.date));
        return `
            <section class="member-portal-card">
                <h2>Recent Activity</h2>
                ${activity.length ? activity.map(transaction => `
                    <div class="member-portal-row">
                        <div class="member-portal-row-main">
                            <strong>${transaction.type === 'income' ? '💰' : '💳'} ${escapeMemberPortalText(transaction.type === 'income' ? `Made ${transaction.category || 'contribution'}: ${transaction.description || ''}` : `Expense: ${transaction.description || ''}`)}</strong>
                            <p class="member-portal-muted">${this.formatDate(transaction.date)}</p>
                        </div>
                        ${transaction.type === 'income' ? `<strong>${this.formatCurrency(transaction.amount)}</strong>` : ''}
                    </div>`).join('') : '<p class="member-portal-empty">No recent activity.</p>'}
            </section>`;
    }

    renderAnnouncements() {
        const announcements = [...this.publicAnnouncements, ...this.notifications]
            .sort((a, b) => new Date(b.publishedAt || b.sentAt || b.createdAt) - new Date(a.publishedAt || a.sentAt || a.createdAt));
        const filtered = this.announcementFilter === 'all'
            ? announcements
            : announcements.filter(item => this.announcementCategory(item) === this.announcementFilter);
        const filters = [
            ['all', 'All'],
            ['announcement', '📢 Announcements'],
            ['event', '📅 Events'],
            ['reminder', '⏰ Reminders'],
            ['urgent', '🚨 Urgent'],
        ];
        return `
            <section class="member-portal-card">
                <div class="member-portal-section-heading">
                    <div>
                        <h2>Notifications &amp; announcements</h2>
                        <p class="member-portal-muted">Personal alerts and church website updates.</p>
                        ${this.announcementsUpdatedAt ? `<p class="member-portal-muted">Checked ${this.announcementsUpdatedAt.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' })}</p>` : ''}
                    </div>
                    <button class="member-portal-quick-action" type="button" data-member-action="refresh-announcements" ${this.refreshingAnnouncements ? 'disabled' : ''}>
                        ${this.refreshingAnnouncements ? 'Refreshing…' : 'Refresh'}
                    </button>
                </div>
                ${this.errors.notifications || this.errors.publicAnnouncements ? `<p class="member-portal-error">${escapeMemberPortalText([this.errors.notifications, this.errors.publicAnnouncements].filter(Boolean).join(' '))} <button class="member-portal-link" type="button" data-member-action="refresh">Try again</button></p>` : ''}
                <div class="member-portal-filter-list">
                    ${filters.map(([value, label]) => `<button type="button" class="member-portal-filter ${this.announcementFilter === value ? 'active' : ''}" data-member-action="announcement-filter" data-filter="${value}">${label} (${value === 'all' ? announcements.length : announcements.filter(item => this.announcementCategory(item) === value).length})</button>`).join('')}
                </div>
                ${filtered.length ? filtered.map(notification => `
                    <article class="member-portal-announcement" style="--announcement-color:${this.announcementColor(this.announcementCategory(notification))}">
                        <div class="member-portal-row-main">
                            <strong>${escapeMemberPortalText(notification.title || 'Church update')}</strong>
                            <p>${escapeMemberPortalText(notification.body || '')}</p>
                            <p class="member-portal-muted">${this.formatDate(notification.publishedAt || notification.sentAt || notification.createdAt)} · ${notification.source === 'website' ? 'Church website' : 'Member notification'}</p>
                        </div>
                        ${notification.priority === 'high' || notification.type === 'urgent' ? '<span class="member-portal-priority">URGENT</span>' : ''}
                    </article>`).join('') : '<p class="member-portal-empty">No announcements yet.</p>'}
            </section>`;
    }

    async refreshAnnouncements() {
        if (this.refreshingAnnouncements) return;
        this.refreshingAnnouncements = true;
        this.render();

        const [notificationsResult, publicResult] = await Promise.allSettled([
            this.request('/notifications/mine?limit=50').then(response => response.json()),
            this.request('/announcements?limit=50').then(response => response.json()),
        ]);

        if (notificationsResult.status === 'fulfilled') {
            this.notifications = Array.isArray(notificationsResult.value.notifications)
                ? notificationsResult.value.notifications
                : [];
            this.errors.notifications = '';
        } else {
            this.errors.notifications = notificationsResult.reason.message || 'Could not load member notifications.';
            console.error('Member notification refresh failed:', notificationsResult.reason);
        }

        if (publicResult.status === 'fulfilled') {
            this.publicAnnouncements = Array.isArray(publicResult.value.announcements)
                ? publicResult.value.announcements.map(announcement => ({ ...announcement, type: 'announcement', source: 'website' }))
                : [];
            this.errors.publicAnnouncements = '';
        } else {
            this.errors.publicAnnouncements = publicResult.reason.message || 'Could not load church announcements.';
            console.error('Public announcement refresh failed:', publicResult.reason);
        }

        this.announcementsUpdatedAt = new Date();
        this.refreshingAnnouncements = false;
        this.render();
    }

    renderCalendar() {
        const year = this.calendarMonth.getFullYear();
        const month = this.calendarMonth.getMonth();
        const firstWeekday = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const cells = [];
        for (let i = 0; i < firstWeekday; i++) cells.push('<span class="member-portal-calendar-cell empty"></span>');
        for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(year, month, day);
            const dateKey = this.dateKey(date);
            const isSelected = dateKey === this.dateKey(this.selectedCalendarDate);
            const isToday = dateKey === this.dateKey(new Date());
            const events = this.getCalendarEvents(date);
            const eventTitle = events.map(event => event.name).join(', ');
            const hasFeast = events.some(event => event.type === 'holiday');
            const hasFast = events.some(event => event.type === 'fast');
            cells.push(`<button type="button" class="member-portal-calendar-cell ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''} ${hasFeast ? 'has-feast' : ''} ${hasFast ? 'has-fast' : ''}" data-member-action="select-calendar-day" data-date="${dateKey}" aria-label="${escapeMemberPortalText(date.toLocaleDateString('en-AU', { dateStyle: 'full' }))}${eventTitle ? `: ${escapeMemberPortalText(eventTitle)}` : ''}" title="${escapeMemberPortalText(eventTitle)}"><strong>${day}</strong><small>${escapeMemberPortalText(this.getEritreanDateParts(date).day)}</small></button>`);
        }
        while (cells.length % 7) cells.push('<span class="member-portal-calendar-cell empty"></span>');
        const selected = this.selectedCalendarDate;
        const feast = this.getGregorianFeast(selected);
        const fastingEvent = this.getGregorianFast(selected);
        return `
            <section class="member-portal-card">
                <div class="member-portal-section-heading">
                    <button class="member-portal-calendar-nav" type="button" data-member-action="calendar-previous" aria-label="Previous month">‹</button>
                    <h2>${MEMBER_PORTAL_MONTHS[month]} ${year}</h2>
                    <button class="member-portal-calendar-nav" type="button" data-member-action="calendar-next" aria-label="Next month">›</button>
                </div>
                <button class="member-portal-link" type="button" data-member-action="calendar-today">Today</button>
                <div class="member-portal-calendar-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => `<span class="member-portal-calendar-weekday">${day}</span>`).join('')}${cells.join('')}</div>
                <div class="member-portal-calendar-legend"><span>Selected date</span><span>Today</span><span>Feast or special fast</span></div>
            </section>
            <section class="member-portal-card">
                <h2>Selected date</h2>
                <p><strong>Gregorian:</strong> ${escapeMemberPortalText(selected.toLocaleDateString('en-AU', { dateStyle: 'full' }))}</p>
                <p><strong>Eritrean:</strong> ${escapeMemberPortalText(this.formatEritreanDate(selected))}</p>
                <p><strong>ትግርኛ:</strong> ${escapeMemberPortalText(this.formatEritreanDate(selected, true))}</p>
                <p><strong>Day:</strong> ${escapeMemberPortalText(this.getEritreanWeekday(selected))}</p>
                ${fastingEvent ? `<p class="member-portal-highlight">🙏 ${escapeMemberPortalText(fastingEvent)}</p>` : ''}
                ${feast ? `<p class="member-portal-highlight">🎉 ${escapeMemberPortalText(feast)}</p>` : ''}
            </section>`;
    }

    renderKidsProgram() {
        const weeks = Array.isArray(this.kidsProgram?.weeks) ? this.kidsProgram.weeks : [];
        const week = weeks.find(item => Number(item.week) === Number(this.selectedKidsWeek));
        return `
            <section class="member-portal-card">
                <div class="member-portal-section-heading">
                    <button class="member-portal-calendar-nav" type="button" data-member-action="kids-previous" aria-label="Previous month">‹</button>
                    <h2>Kids Program · ${MEMBER_PORTAL_MONTHS[this.kidsMonth.getMonth()]} ${this.kidsMonth.getFullYear()}</h2>
                    <button class="member-portal-calendar-nav" type="button" data-member-action="kids-next" aria-label="Next month">›</button>
                </div>
                ${this.errors.kids ? `<p class="member-portal-error">${escapeMemberPortalText(this.errors.kids)}</p>` : ''}
                ${weeks.length ? `
                    <div class="member-portal-week-list">${weeks.map(item => `<button type="button" class="member-portal-filter ${Number(this.selectedKidsWeek) === Number(item.week) ? 'active' : ''}" data-member-action="kids-week" data-week="${item.week}">Week ${item.week}</button>`).join('')}</div>
                    ${week ? `<h3>Week ${week.week}: ${escapeMemberPortalText(week.theme || '')}</h3>
                    ${KIDS_PROGRAM_SECTIONS.map(([key, title]) => {
                        const value = week[key];
                        if (!value || (Array.isArray(value) && value.length === 0)) return '';
                        return `<details class="member-portal-program-section" ${key === 'theme' || key === 'memoryVerse' ? 'open' : ''}><summary>${title}</summary><div>${this.renderProgramValue(value)}</div></details>`;
                    }).join('')}` : ''}`
                    : '<p class="member-portal-empty">No kids program is available for this month.</p>'}
            </section>`;
    }

    renderSettings() {
        const settings = [
            ['eventAnnouncements', 'Event announcements', 'Updates about church events'],
            ['paymentReminders', 'Payment reminders', 'Tithe and contribution reminders'],
            ['prayerRequests', 'Prayer requests', 'Church prayer requests and updates'],
        ];
        return `
            <section class="member-portal-card">
                <h2>Account</h2>
                <p><strong>${escapeMemberPortalText(`${this.member.firstName || ''} ${this.member.lastName || ''}`.trim())}</strong></p>
                <p class="member-portal-muted">${escapeMemberPortalText(this.member.email || '')} · Church Member</p>
            </section>
            <section class="member-portal-card">
                <h2>Notifications</h2>
                ${this.errors.settings ? `<p class="member-portal-error">${escapeMemberPortalText(this.errors.settings)}</p>` : ''}
                ${settings.map(([key, title, description]) => `<label class="member-portal-setting-row"><span><strong>${title}</strong><small>${description}</small></span><input type="checkbox" data-member-setting="${key}" ${this.notificationSettings[key] ? 'checked' : ''} ${this.savingSetting ? 'disabled' : ''}></label>`).join('')}
                <p class="member-portal-muted">Emergency alerts may be sent even when preferences are disabled.</p>
            </section>
            <section class="member-portal-card">
                <h2>Support</h2>
                <p>Need help with your account? Contact the church office.</p>
                <a class="member-portal-button member-portal-button-link" href="mailto:stmichaelerotc@gmail.com">Email the church</a>
                <p class="member-portal-muted">60 Osborne St, Joondanna WA 6060 · erotc.org</p>
            </section>`;
    }

    async onClick(event) {
        const accountMenu = this.root.querySelector('#member-portal-account-menu');
        if (accountMenu?.open && !event.target.closest('.member-portal-avatar-menu')) {
            accountMenu.open = false;
        }

        const tab = event.target.closest('[data-member-tab]');
        if (tab && this.root.contains(tab)) {
            const nextTab = tab.dataset.memberTab;
            if (MEMBER_PORTAL_TABS.includes(nextTab)) {
                this.activeTab = nextTab;
                this.mobileMenuOpen = false;
                this.feedback.hidden = true;
                this.render();
            }
            return;
        }

        const action = event.target.closest('[data-member-action]');
        if (!action || !this.root.contains(action)) return;

        if (action.dataset.memberAction === 'toggle-mobile-menu') {
            this.mobileMenuOpen = !this.mobileMenuOpen;
            this.updateMobileMenu();
        } else if (action.dataset.memberAction === 'logout') {
            await window.authSystem?.logout();
        } else if (action.dataset.memberAction === 'refresh') {
            await this.load();
        } else if (action.dataset.memberAction === 'refresh-announcements') {
            await this.refreshAnnouncements();
        } else if (action.dataset.memberAction === 'receipt') {
            await this.downloadPdf(
                `/members/me/giving/receipt/${encodeURIComponent(action.dataset.transactionId)}`,
                `Giving_Receipt_${action.dataset.transactionId}.pdf`,
                action
            );
        } else if (action.dataset.memberAction === 'statement') {
            const year = this.root.querySelector('#member-statement-year')?.value;
            if (!year) return;
            await this.downloadPdf(
                `/members/me/giving/statement?year=${encodeURIComponent(year)}`,
                `Giving_Statement_${year}.pdf`,
                action
            );
        } else if (action.dataset.memberAction === 'toggle-giving-actions') {
            this.showGivingActions = !this.showGivingActions;
            this.render();
        } else if (action.dataset.memberAction === 'toggle-statement') {
            this.showStatementOptions = !this.showStatementOptions;
            this.render();
        } else if (action.dataset.memberAction === 'announcement-filter') {
            this.announcementFilter = action.dataset.filter;
            this.render();
        } else if (action.dataset.memberAction === 'print-card') {
            window.print();
        } else if (action.dataset.memberAction === 'calendar-previous' || action.dataset.memberAction === 'calendar-next') {
            this.calendarMonth.setMonth(this.calendarMonth.getMonth() + (action.dataset.memberAction === 'calendar-next' ? 1 : -1));
            this.render();
        } else if (action.dataset.memberAction === 'calendar-today') {
            this.selectedCalendarDate = new Date();
            this.calendarMonth = new Date(this.selectedCalendarDate.getFullYear(), this.selectedCalendarDate.getMonth(), 1);
            this.render();
        } else if (action.dataset.memberAction === 'select-calendar-day') {
            const [year, month, day] = action.dataset.date.split('-').map(Number);
            this.selectedCalendarDate = new Date(year, month - 1, day);
            this.render();
        } else if (action.dataset.memberAction === 'kids-previous' || action.dataset.memberAction === 'kids-next') {
            this.kidsMonth.setMonth(this.kidsMonth.getMonth() + (action.dataset.memberAction === 'kids-next' ? 1 : -1));
            this.selectedKidsWeek = 1;
            await this.loadKidsProgram();
        } else if (action.dataset.memberAction === 'kids-week') {
            this.selectedKidsWeek = Number(action.dataset.week);
            this.render();
        }
    }

    async onChange(event) {
        const target = event.target;
        if (target.id === 'member-statement-year') {
            this.statementYear = Number(target.value);
            return;
        }
        const setting = target.dataset?.memberSetting;
        if (!setting) return;

        const previousValue = this.notificationSettings[setting];
        this.notificationSettings = { ...this.notificationSettings, [setting]: target.checked };
        this.savingSetting = setting;
        this.errors.settings = '';
        this.render();
        try {
            const response = await this.request('/members/me/notification-settings', {
                method: 'PUT',
                body: JSON.stringify({ [setting]: target.checked }),
            });
            const result = await response.json();
            this.notificationSettings = {
                paymentReminders: result.settings?.paymentReminders !== false,
                eventAnnouncements: result.settings?.eventAnnouncements !== false,
                prayerRequests: result.settings?.prayerRequests !== false,
            };
        } catch (error) {
            this.notificationSettings = { ...this.notificationSettings, [setting]: previousValue };
            this.errors.settings = error.message || 'Could not save notification preference.';
            console.error('Member notification preference update failed:', error);
        } finally {
            this.savingSetting = '';
            this.render();
        }
    }

    async loadKidsProgram() {
        this.kidsProgram = null;
        this.errors.kids = '';
        this.render();
        try {
            const response = await fetch(`${window.Config.getApiBaseUrl()}/kids-program/${this.kidsMonth.getFullYear()}/${this.kidsMonth.getMonth() + 1}`);
            if (!response.ok) throw new Error(`Could not load kids program (${response.status}).`);
            const result = await response.json();
            this.kidsProgram = result.success ? result.data : null;
            if (this.kidsProgram?.weeks?.length && !this.kidsProgram.weeks.some(item => Number(item.week) === Number(this.selectedKidsWeek))) {
                this.selectedKidsWeek = Number(this.kidsProgram.weeks[0].week);
            }
        } catch (error) {
            this.errors.kids = error.message || 'Could not load the kids program.';
            console.error('Kids program load failed:', error);
        }
        this.render();
    }

    async downloadPdf(path, filename, button) {
        this.feedback.hidden = true;
        const originalText = button.textContent;
        button.disabled = true;
        button.textContent = 'Preparing…';
        try {
            const response = await this.request(path);
            const objectUrl = URL.createObjectURL(await response.blob());
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        } catch (error) {
            console.error('Member portal PDF download failed:', error);
            this.feedback.textContent = error.message || 'Could not download the PDF.';
            this.feedback.hidden = false;
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    }

    formatCurrency(amount) {
        const value = Number(amount);
        return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' })
            .format(Number.isFinite(value) ? value : 0);
    }

    formatDate(value) {
        if (!value) return 'Not provided';
        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? 'Not provided'
            : date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    getUnpaidMonths() {
        return (Array.isArray(this.titheStatus?.paymentHistory) ? this.titheStatus.paymentHistory : [])
            .filter(month => !month.paid)
            .map(month => {
                const [year, monthNumber] = String(month.month || '').split('-').map(Number);
                const dueDate = year && monthNumber ? new Date(year, monthNumber, 0) : null;
                return {
                    ...month,
                    dueDate: dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null,
                };
            });
    }

    isCurrentMonth(monthKey) {
        const [year, month] = String(monthKey || '').split('-').map(Number);
        const now = new Date();
        return year === now.getFullYear() && month === now.getMonth() + 1;
    }

    dateKey(date) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }

    formatEritreanDate(date, tigrinya = false) {
        const locale = tigrinya ? 'ti-ET-u-ca-ethiopic' : 'en-ET-u-ca-ethiopic';
        try {
            return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
        } catch (error) {
            console.error('Eritrean calendar formatting failed:', error);
            return date.toLocaleDateString('en-AU');
        }
    }

    getEritreanWeekday(date) {
        try {
            return new Intl.DateTimeFormat('ti-ET', { weekday: 'long' }).format(date);
        } catch (error) {
            console.error('Tigrinya weekday formatting failed:', error);
            return date.toLocaleDateString('en-AU', { weekday: 'long' });
        }
    }

    getEritreanDateParts(date) {
        let monthName = '';
        let monthIndex = -1;
        let day;
        let year;
        try {
            const parts = new Intl.DateTimeFormat('en-ET-u-ca-ethiopic', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
            }).formatToParts(date);
            monthName = parts.find(part => part.type === 'month')?.value || '';
            monthIndex = ERITREAN_MONTHS.findIndex(month => month.toLowerCase() === monthName.toLowerCase());
            day = Number(parts.find(part => part.type === 'day')?.value);
            year = Number(parts.find(part => part.type === 'year')?.value);
        } catch (error) {
            console.error('Eritrean date formatting failed; using calendar conversion:', error);
        }
        if (monthIndex < 0 || !Number.isInteger(day) || !Number.isInteger(year)) {
            const gregorianYear = date.getFullYear();
            const newYearDay = isGregorianLeap(gregorianYear) ? 12 : 11;
            year = date.getMonth() < 8 || (date.getMonth() === 8 && date.getDate() < newYearDay)
                ? gregorianYear - 8
                : gregorianYear - 7;
            const startUtc = ethiopianNewYearUtc(year);
            const start = new Date(startUtc.getUTCFullYear(), startUtc.getUTCMonth(), startUtc.getUTCDate(), 12);
            const normalized = new Date(gregorianYear, date.getMonth(), date.getDate(), 12);
            let remainingDays = Math.floor((normalized - start) / 86400000);
            if (remainingDays < 0) {
                year -= 1;
                const previousStartUtc = ethiopianNewYearUtc(year);
                const previousStart = new Date(previousStartUtc.getUTCFullYear(), previousStartUtc.getUTCMonth(), previousStartUtc.getUTCDate(), 12);
                remainingDays = Math.floor((normalized - previousStart) / 86400000);
            }
            monthIndex = 0;
            while (remainingDays >= ethiopianMonthLength(monthIndex, year) && monthIndex < 12) {
                remainingDays -= ethiopianMonthLength(monthIndex, year);
                monthIndex += 1;
            }
            day = remainingDays + 1;
            monthName = ERITREAN_MONTHS[monthIndex];
        }
        return {
            day,
            month: monthName,
            year,
            monthIndex,
        };
    }

    getCalendarEvents(date) {
        try {
            const { day, monthIndex, year } = this.getEritreanDateParts(date);
            if (monthIndex < 0 || !Number.isInteger(day) || !Number.isInteger(year)) return [];
            if (!this.calendarEventCache.has(year)) {
                this.calendarEventCache.set(year, getEthiopianEvents(year));
            }
            return this.calendarEventCache.get(year)[`${monthIndex}-${day}`] || [];
        } catch (error) {
            console.error('Eritrean calendar event lookup failed:', error);
            return [];
        }
    }

    getGregorianFeast(date) {
        return this.getCalendarEvents(date)
            .filter(event => event.type === 'holiday')
            .map(event => event.name)
            .join(' · ');
    }

    getGregorianFast(date) {
        return this.getCalendarEvents(date)
            .filter(event => event.type === 'fast')
            .map(event => event.name)
            .join(' · ');
    }

    announcementColor(type) {
        return ({
            announcement: '#2563eb',
            event: '#059669',
            reminder: '#d97706',
            urgent: '#dc2626',
        })[type] || '#64748b';
    }

    announcementCategory(item) {
        const type = String(item.type || '').toLowerCase();
        if (type === 'urgent' || item.priority === 'high') return 'urgent';
        if (type.includes('event')) return 'event';
        if (type.includes('reminder') || type.includes('payment') || type.includes('tithe')) return 'reminder';
        return 'announcement';
    }

    renderProgramValue(value) {
        if (Array.isArray(value)) {
            return `<ul>${value.map(item => `<li>${this.renderProgramValue(item)}</li>`).join('')}</ul>`;
        }
        if (value && typeof value === 'object') {
            return `<dl>${Object.entries(value).map(([key, item]) => `<dt>${escapeMemberPortalText(key.replace(/([A-Z])/g, ' $1'))}</dt><dd>${this.renderProgramValue(item)}</dd>`).join('')}</dl>`;
        }
        return `<p>${escapeMemberPortalText(value)}</p>`;
    }
}

export async function initMemberPortal() {
    const root = document.getElementById('member-portal');
    if (!root) throw new Error('Member portal container was not found.');
    await new MemberPortal(root).init();
}
