// announcements.js - Date-aware announcement card for the home page.
// Shows time-sensitive announcements within their date window; otherwise shows the default.
(function () {
  'use strict';

  // Default (evergreen) announcement shown when no time-sensitive one is active.
  var DEFAULT_ANNOUNCEMENT = {
    icon: 'fa-bullhorn',
    title: 'Announcements',
    body: [
      'Join us for our Sunday service at 9:00 AM. All are welcome!',
      'Sunday School registration is now open for children ages 5-12.'
    ]
  };
  var API_BASE_URL = window.API_BASE_URL || 'https://erotc.org';

  // Time-sensitive announcements. `start` / `end` are inclusive (YYYY-MM-DD).
  // If multiple are active, the one with the latest `end` date wins.
  // After its window passes, the default announcement is shown again.
  var TIME_SENSITIVE = [
    {
      id: 'annual-celebration-2026',
      start: '2026-10-15',
      end: '2026-11-23',
      articleId: 'annual-celebration-2026',
      badge: 'Annual Celebration',
      heading: 'Holy Mass & Sacred Music',
      orgLine: 'St. Michael Eritrean Orthodox Tewahdo Church',
      dateLabel: 'Saturday, 21 November 2026',
      venue: "St Luke's Anglican Church, Maylands WA 6051",
      intro: 'Join us for our Annual Celebration — a grand day of prayer, Holy Mass, sacred music, and fellowship. All beloved members, spiritual fathers, sister churches, and community friends are warmly invited.',
      schedule: [
        { time: '05:00 AM', label: 'Morning Prayer (Mahlet)' },
        { time: '08:00 AM', label: 'Divine Liturgy / Holy Mass (Kidase)' },
        { time: '10:00 AM', label: 'Guests, Dignitaries & Sermon' },
        { time: '11:00 AM', label: 'Youth Hymns (Mezmur)' },
        { time: '11:30 AM', label: 'Sacred Music & Community Feast' }
      ],
      parking: "General parking: large unpaved lot down Ninth Avenue (near McDonald's / KFC and Guildford Road). Church bays reserved for Priests, Elders & disability permit holders.",
      parkingAddress: "Ninth Avenue, Maylands WA 6051 (off Guildford Road, beside McDonald's / KFC)",
      parkingMapUrl: "https://www.google.com/maps/search/?api=1&query=Ninth+Avenue+%26+Guildford+Road%2C+Maylands+WA+6051",
      verse: '"Praise Him with resounding cymbals. Let everything that has breath praise the Lord." — Psalm 150:5-6',
      cta: 'Read full invitation'
    }
  ];

  function todayStr() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function pickAnnouncement() {
    var today = todayStr();
    var active = TIME_SENSITIVE.filter(function (a) {
      return today >= a.start && today <= a.end;
    });
    if (!active.length) return null;
    active.sort(function (a, b) {
      return (b.end > a.end) ? 1 : (b.end < a.end) ? -1 : 0;
    });
    return active[0];
  }

  function escapeHtml(text) {
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function renderDefault(container) {
    var a = DEFAULT_ANNOUNCEMENT;
    var html = '<h3><i class="fas ' + a.icon + '"></i> ' + escapeHtml(a.title) + '</h3>';
    a.body.forEach(function (p) {
      html += '<p>' + escapeHtml(p) + '</p>';
    });
    container.innerHTML = html;
  }

  function renderPublicAnnouncement(container, announcement) {
    var title = escapeHtml(announcement.title || 'Church Announcement');
    var paragraphs = String(announcement.body || '')
      .split(/\n+/)
      .map(function (line) { return line.trim(); })
      .filter(Boolean)
      .map(function (line) { return '<p>' + escapeHtml(line) + '</p>'; })
      .join('');
    var publishedAt = announcement.publishedAt || announcement.createdAt;
    var date = publishedAt ? new Date(publishedAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    }) : '';

    container.innerHTML =
      '<h3><i class="fas fa-bullhorn"></i> Latest Church Announcement</h3>' +
      '<h4>' + title + '</h4>' +
      (date ? '<p class="announcement-date">' + escapeHtml(date) + '</p>' : '') +
      paragraphs;
  }

  function renderEvent(container, a) {
    var html = '';
    html += '<div class="announcement-badge"><i class="fas fa-star"></i> ' + escapeHtml(a.badge) + '</div>';
    html += '<h3><i class="fas fa-music"></i> ' + escapeHtml(a.heading) + '</h3>';
    if (a.orgLine) {
      html += '<p class="announcement-org">' + escapeHtml(a.orgLine) + '</p>';
    }
    html += '<div class="announcement-where">';
    html += '<div class="announcement-where-row"><i class="fas fa-calendar-day"></i> <span>' + escapeHtml(a.dateLabel) + '</span></div>';
    html += '<div class="announcement-where-row"><i class="fas fa-map-marker-alt"></i> <span>' + escapeHtml(a.venue) + '</span></div>';
    html += '</div>';
    html += '<p class="announcement-intro">' + escapeHtml(a.intro) + '</p>';
    html += '<div class="announcement-schedule">';
    a.schedule.forEach(function (s) {
      html += '<div class="announcement-schedule-item"><span class="announcement-time">' +
        escapeHtml(s.time) + '</span><span class="announcement-label">' +
        escapeHtml(s.label) + '</span></div>';
    });
    html += '</div>';
    html += '<div class="announcement-parking">';
    html += '<div class="announcement-parking-row"><i class="fas fa-car"></i> <span>' + escapeHtml(a.parking) + '</span></div>';
    if (a.parkingAddress) {
      html += '<div class="announcement-parking-addr"><i class="fas fa-map-pin"></i> <strong>Parking address:</strong> ' + escapeHtml(a.parkingAddress) + '</div>';
    }
    if (a.parkingMapUrl) {
      html += '<a class="announcement-map-link" href="' + escapeHtml(a.parkingMapUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-map-marked-alt"></i> Open in Google Maps</a>';
    }
    html += '</div>';
    html += '<blockquote class="announcement-verse">' + escapeHtml(a.verse) + '</blockquote>';
    html += '<button type="button" class="btn-primary announcement-read-more" data-article-id="' +
      escapeHtml(a.articleId) + '"><i class="fas fa-scroll"></i> ' + escapeHtml(a.cta) + '</button>';
    container.innerHTML = html;
  }

  // Open the full invitation article in the Articles section.
  window.openAnnouncementArticle = async function (articleId) {
    if (typeof window.showPage === 'function') {
      window.showPage('articles');
    }
    // Wait for the article system + its index to be ready (loaded async).
    var tries = 0;
    while ((!window.articleSystem || !window.articleSystem.articles || !window.articleSystem.articles.length) && tries < 200) {
      await new Promise(function (r) { setTimeout(r, 50); });
      tries++;
    }
    if (window.articleSystem && typeof window.articleSystem.showArticle === 'function') {
      window.articleSystem.showArticle(articleId);
    }
  };

  async function init() {
    var container = document.getElementById('announcement-card');
    if (!container) return;

    try {
      var response = await fetch(API_BASE_URL + '/api/announcements?limit=1');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var result = await response.json();
      var latest = result && Array.isArray(result.announcements) ? result.announcements[0] : null;
      if (latest) {
        renderPublicAnnouncement(container, latest);
      } else {
        renderTimeSensitiveOrDefault(container);
      }
    } catch (error) {
      console.error('Could not load public announcements:', error);
      renderTimeSensitiveOrDefault(container);
    }

    // Delegated click for the "read more" button.
    container.addEventListener('click', function (e) {
      var btn = e.target.closest('.announcement-read-more');
      if (btn) {
        e.preventDefault();
        var articleId = btn.getAttribute('data-article-id');
        if (articleId) window.openAnnouncementArticle(articleId);
      }
    });
  }

  function renderTimeSensitiveOrDefault(container) {
    var active = pickAnnouncement();
    if (active) renderEvent(container, active);
    else renderDefault(container);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
