/**
 * Church Certificates Module
 */
const Certificates = (() => {
  const API = (window.Config ? window.Config.getApiBaseUrl().replace(/\/api$/, '') : null)
    || 'http://localhost:3001';

  let currentPage = 1;
  let debounceTimer = null;
  let visibleTranslationLanguage = 'english';
  let selectedMemberBirthDates = { primary: '', secondary: '' };
  let selectedMemberNames = { primary: '', secondary: '' };
  let existingMarriageDetails = {};
  let memberResultsById = new Map();

  function authHeaders() {
    const token = window.authSystem?.getToken()
      || localStorage.getItem('authToken') || sessionStorage.getItem('authToken')
      || localStorage.getItem('token') || sessionStorage.getItem('token') || '';
    return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  const TYPE_LABELS = {
    baptism:    '✝ Baptism',
    marriage:   '💍 Marriage',
    membership: '🏛 Membership',
    chrismation:'🕊 Chrismation',
    death:      '🕯 Memorial',
    other:      '📄 Other'
  };

  const FORM_LABELS = {
    english: {
      language: 'Certificate language',
      languageHelp: 'Choose the certificate output language.',
      type: 'Certificate Type *',
      primary: 'Primary Member *',
      groomMember: 'Groom *',
      child: 'Child *',
      spouse: 'Second Member *',
      brideMember: 'Bride *',
      eventDate: 'Event Date *',
      baptismDate: 'Baptism Date *',
      officiant: 'Officiant',
      witnesses: 'Witnesses',
      notes: 'Notes',
      fee: 'Fee ($)',
      baptismHeading: 'Baptism Details',
      marriageHeading: 'Marriage Details',
      groom: 'Groom Baptism Certificate Number *',
      bride: 'Bride Baptism Certificate Number *',
      bannsHeading: 'Marriage banns (three dates required)',
      bannsDate: index => `Banns Date ${index} *`,
      selectFirstMember: 'Select the first member above',
      selectSecondMember: 'Select the second member above',
      entryLanguage: 'Enter values in',
      entryHelp: 'Each language is saved separately; switching languages keeps the other values.',
      name: 'Name *',
      baptismName: 'Baptismal Name *',
      dob: 'Date of Birth *',
      birthplace: 'Place of Birth *',
      nationality: 'Nationality *',
      father: "Father's Name *",
      mother: "Mother's Name *",
      godparent: 'Godfather or Godmother Name *',
      priest: 'Confession Priest *',
      save: 'Save Certificate',
      saving: 'Saving…',
      cancel: 'Cancel',
      searchMember: 'Search member…',
      searchSpouse: 'Search spouse member…',
      priestPlaceholder: 'Priest / officiant name',
      commaNames: 'Comma-separated names',
      languages: { english: 'English', tigrinya: 'Tigrinya', bilingual: 'Bilingual' },
      types: { baptism: 'Baptism', marriage: 'Marriage', membership: 'Membership', chrismation: 'Chrismation', death: 'Memorial', other: 'Other' }
    },
    tigrinya: {
      language: 'ቋንቋ ምስክር ወረቐት',
      languageHelp: 'ናይ ምስክር ወረቐት ቋንቋ ምረጽ።',
      type: 'ዓይነት ምስክር ወረቐት *',
      primary: 'ቀንዲ ኣባል *',
      groomMember: 'መርዓዊ *',
      child: 'ቆልዓ *',
      spouse: 'ካልኣይ ኣባል *',
      brideMember: 'መርዓት *',
      eventDate: 'ዕለት *',
      baptismDate: 'ዕለተ ጥምቀት *',
      officiant: 'ኣገልጋሊ',
      witnesses: 'ምስክራት',
      notes: 'መብርሂ',
      fee: 'ክፍሊት ($)',
      baptismHeading: 'ዝርዝር ጥምቀት',
      marriageHeading: 'ዝርዝር መርዓ',
      groom: 'ቁጽሪ ምስክር ወረቐት ጥምቀት መርዓዊ *',
      bride: 'ቁጽሪ ምስክር ወረቐት ጥምቀት መርዓት *',
      bannsHeading: 'ኣዋጅ መርዓ (ሰለስተ ዕለታት የድሊ)',
      bannsDate: index => `ዕለት ኣዋጅ ${index} *`,
      selectFirstMember: 'ኣብ ላዕሊ ቀዳማይ ኣባል ምረጽ',
      selectSecondMember: 'ኣብ ላዕሊ ካልኣይ ኣባል ምረጽ',
      entryLanguage: 'እሴታት ብቋንቋ ኣእቱ',
      entryHelp: 'ነፍሲ ወከፍ ቋንቋ ብተናጸል ይቕመጥ፤ ቋንቋ ክትቅይር ከለኻ እቲ ካልእ እሴታት ኣይጠፍእን።',
      name: 'ሙሉ ስም *',
      baptismName: 'ስመ ጥምቀት *',
      dob: 'ዕለተ ልደት *',
      birthplace: 'ቦታ ልደት *',
      nationality: 'ዜግነት *',
      father: 'ስም ኣቦ *',
      mother: 'ስም ኣደ *',
      godparent: 'ስም ኣቦ ወይ ኣደ ጥምቀት *',
      priest: 'ኣቦ መናዘዝቲ *',
      save: 'ምስክር ወረቐት ዓቅብ',
      saving: 'ይቕመጥ ኣሎ…',
      cancel: 'ሰርዝ',
      searchMember: 'ብስም ኣባል ድለይ…',
      searchSpouse: 'ብስም መጻምድቲ ድለይ…',
      priestPlaceholder: 'ካህን',
      commaNames: 'ስማት ብኮማ ፍለ',
      languages: { english: 'እንግሊዝኛ', tigrinya: 'ትግርኛ', bilingual: 'ክልቲኡ' },
      types: { baptism: 'ጥምቀት', marriage: 'መርዓ', membership: 'ኣባልነት', chrismation: 'ቅብኣ ሜሮን', death: 'መዘከር', other: 'ካልእ' }
    }
  };

  const EMPTY_TRANSLATIONS = () => ({
    english: {
      child: { fullName: '', baptismName: '', birthPlace: '', nationality: '' },
      parents: { fatherName: '', motherName: '' },
      godparents: { name: '' },
      confessionFather: { name: '' }
    },
    tigrinya: {
      child: { fullName: '', baptismName: '', birthPlace: '', nationality: '' },
      parents: { fatherName: '', motherName: '' },
      godparents: { name: '' },
      confessionFather: { name: '' }
    }
  });

  let baptismTranslations = EMPTY_TRANSLATIONS();

  function selectedLanguage() {
    const outputLanguage = document.getElementById('cert-language')?.value || 'bilingual';
    return outputLanguage === 'bilingual'
      ? (document.getElementById('cert-entry-language')?.value || 'english')
      : outputLanguage;
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function setValue(id, value) {
    const element = document.getElementById(id);
    if (element) element.value = value || '';
  }

  function saveVisibleTranslation() {
    const language = visibleTranslationLanguage;
    baptismTranslations[language] = {
      child: {
        fullName: document.getElementById('cert-baptism-name').value,
        baptismName: document.getElementById('cert-baptismal-name').value,
        birthPlace: document.getElementById('cert-birthplace').value,
        nationality: document.getElementById('cert-nationality').value
      },
      parents: {
        fatherName: document.getElementById('cert-father-name').value,
        motherName: document.getElementById('cert-mother-name').value
      },
      godparents: { name: document.getElementById('cert-godparent-name').value },
      confessionFather: { name: document.getElementById('cert-confession-priest').value }
    };
  }

  function showTranslation(language) {
    const value = baptismTranslations[language];
    visibleTranslationLanguage = language;
    setValue('cert-baptism-name', value.child.fullName);
    setValue('cert-baptismal-name', value.child.baptismName);
    setValue('cert-birthplace', value.child.birthPlace);
    setValue('cert-nationality', value.child.nationality);
    setValue('cert-father-name', value.parents.fatherName);
    setValue('cert-mother-name', value.parents.motherName);
    setValue('cert-godparent-name', value.godparents.name);
    setValue('cert-confession-priest', value.confessionFather.name);
  }

  function updateFormLanguage() {
    const language = selectedLanguage();
    const labels = FORM_LABELS[language];
    const isBilingual = document.getElementById('cert-language').value === 'bilingual';
    const type = document.getElementById('cert-type').value;
    const isBaptism = type === 'baptism';
    const typeSelect = document.getElementById('cert-type');
    const selectedTypeOption = typeSelect.options[typeSelect.selectedIndex];

    setText('cert-language-label', labels.language);
    setText('cert-language-help', labels.languageHelp);
    setText('cert-type-label', labels.type);
    setText('cert-primary-member-label', isBaptism ? labels.child : type === 'marriage' ? labels.groomMember : labels.primary);
    setText('cert-secondary-member-label', type === 'marriage' ? labels.brideMember : labels.spouse);
    setText('cert-event-date-label', isBaptism ? labels.baptismDate : labels.eventDate);
    setText('cert-officiant-label', labels.officiant);
    setText('cert-witnesses-label', labels.witnesses);
    setText('cert-notes-label', labels.notes);
    setText('cert-fee-label', labels.fee);
    setText('cert-baptism-heading', labels.baptismHeading);
    setText('cert-marriage-heading', labels.marriageHeading);
    setText('cert-entry-language-label', labels.entryLanguage);
    setText('cert-entry-language-help', labels.entryHelp);
    setText('cert-baptism-name-label', labels.name);
    setText('cert-baptismal-name-label', labels.baptismName);
    setText('cert-dob-label', labels.dob);
    setText('cert-birthplace-label', labels.birthplace);
    setText('cert-nationality-label', labels.nationality);
    setText('cert-father-name-label', labels.father);
    setText('cert-mother-name-label', labels.mother);
    setText('cert-godparent-name-label', labels.godparent);
    setText('cert-confession-priest-label', labels.priest);
    setText('cert-groom-label', labels.groom);
    setText('cert-bride-label', labels.bride);
    setText('cert-banns-heading', labels.bannsHeading);
    [1, 2, 3].forEach(index => setText(`cert-banns-${index}-label`, labels.bannsDate(index)));
    setText('cert-groom-member', `${document.getElementById('cert-member-search').value || labels.selectFirstMember}${selectedMemberBirthDates.primary ? ` · ${selectedMemberBirthDates.primary}` : ''}`);
    setText('cert-bride-member', `${document.getElementById('cert-member2-search').value || labels.selectSecondMember}${selectedMemberBirthDates.secondary ? ` · ${selectedMemberBirthDates.secondary}` : ''}`);
    setText('cert-modal-title', document.getElementById('cert-edit-id').value
      ? (language === 'english' ? 'Edit Certificate' : 'ምስክር ወረቐት ኣስተኻኽል')
      : (language === 'english' ? 'New Certificate' : 'ሓድሽ ምስክር ወረቐት'));
    setText('cert-cancel-btn', labels.cancel);

    const memberSearch = document.getElementById('cert-member-search');
    const spouseSearch = document.getElementById('cert-member2-search');
    const officiant = document.getElementById('cert-officiant');
    const godparents = document.getElementById('cert-godparents');
    const witnesses = document.getElementById('cert-witnesses');
    if (memberSearch) memberSearch.placeholder = labels.searchMember;
    if (spouseSearch) spouseSearch.placeholder = labels.searchSpouse;
    if (officiant) officiant.placeholder = labels.priestPlaceholder;
    if (godparents) godparents.placeholder = labels.commaNames;
    if (witnesses) witnesses.placeholder = labels.commaNames;

    document.querySelectorAll('#cert-language option').forEach(option => {
      option.textContent = labels.languages[option.value];
    });
    document.querySelectorAll('#cert-type option').forEach(option => {
      if (labels.types[option.value]) option.textContent = labels.types[option.value];
      else if (!option.value) option.textContent = language === 'english' ? 'Select type…' : 'ዓይነት ምረጽ…';
    });
    if (selectedTypeOption && type) {
      selectedTypeOption.textContent = labels.types[type];
    }
    document.querySelectorAll('#cert-entry-language option').forEach(option => {
      option.textContent = labels.languages[option.value];
    });

    document.getElementById('cert-entry-language-row').style.display = isBilingual && isBaptism ? '' : 'none';
    document.getElementById('cert-baptism-details').style.display = isBaptism ? '' : 'none';
    document.getElementById('cert-marriage-details').style.display = type === 'marriage' ? '' : 'none';
    document.getElementById('cert-officiant-row').style.display = isBaptism ? 'none' : '';
    document.getElementById('cert-godparents-row').style.display = 'none';
    document.getElementById('cert-witnesses-row').style.display = isBaptism ? 'none' : '';
    document.getElementById('cert-notes-row').style.display = isBaptism ? 'none' : '';
    document.getElementById('cert-fee-row').style.display = isBaptism ? 'none' : '';
    setText('cert-save-btn', labels.save);
    showTranslation(language);
  }

  function formatDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function memberName(m) {
    if (!m) return '—';
    return `${m.firstName || ''} ${m.lastName || ''}`.trim() || '—';
  }

  function isValidDateInput(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(`${value}T00:00:00`);
    const localDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return !Number.isNaN(date.getTime()) && localDate === value;
  }

  // ── Load / List ──────────────────────────────────────────────────────────

  async function load(page = 1) {
    currentPage = page;
    const search = document.getElementById('cert-search')?.value || '';
    const type   = document.getElementById('cert-filter-type')?.value || '';
    const status = document.getElementById('cert-filter-status')?.value || '';
    const year   = document.getElementById('cert-filter-year')?.value || '';

    const params = new URLSearchParams({ page, limit: 20 });
    if (type)   params.set('type', type);
    if (status) params.set('status', status);
    if (year)   params.set('year', year);

    const tbody = document.getElementById('cert-table-body');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="7" style="padding:30px;text-align:center;color:#999;"><i class="fas fa-spinner fa-spin"></i> Loading…</td></tr>';

    try {
      const res  = await fetch(`${API}/api/certificates?${params}`, { headers: authHeaders() });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);

      if (!data.data.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="padding:30px;text-align:center;color:#999;">No certificates found</td></tr>';
        document.getElementById('cert-pagination').innerHTML = '';
        return;
      }

      // Client-side search filter
      let rows = data.data;
      if (search) {
        const q = search.toLowerCase();
        rows = rows.filter(c =>
          (c.certificateNumber || '').toLowerCase().includes(q) ||
          memberName(c.primaryMember).toLowerCase().includes(q) ||
          memberName(c.secondaryMember).toLowerCase().includes(q)
        );
      }

      tbody.innerHTML = rows.map(c => `
        <tr style="border-bottom:1px solid #f0f0f0;" onmouseover="this.style.background='#f8f9fa'" onmouseout="this.style.background=''">
          <td style="padding:10px 12px;white-space:nowrap;font-weight:700;color:#2c3e50;font-family:monospace;">${c.certificateNumber || '—'}</td>
          <td style="padding:10px 12px;"><span class="cert-type-badge">${TYPE_LABELS[c.type] || c.type}</span></td>
          <td style="padding:10px 12px;">
            <div style="font-weight:600;">${memberName(c.primaryMember)}</div>
            ${c.secondaryMember ? `<div style="font-size:.78rem;color:#888;">&amp; ${memberName(c.secondaryMember)}</div>` : ''}
          </td>
          <td style="padding:10px 12px;white-space:nowrap;">${formatDate(c.eventDate)}</td>
          <td style="padding:10px 12px;color:#555;">${c.officiant || '—'}</td>
          <td style="padding:10px 12px;"><span class="cert-badge ${c.status}">${c.status}</span></td>
          <td style="padding:10px 12px;text-align:center;">
            <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
              <button onclick="Certificates.openEdit('${c._id}')" class="btn btn-secondary" style="padding:4px 10px;font-size:.78rem;">
                <i class="fas fa-edit"></i>
              </button>
              <button onclick="Certificates.downloadPDF('${c._id}', '${c.certificateNumber}')" class="btn btn-primary" style="padding:4px 10px;font-size:.78rem;" title="Download PDF">
                <i class="fas fa-file-pdf"></i>
              </button>
              <button onclick="Certificates.sign('${c._id}')" class="btn" style="padding:4px 10px;font-size:.78rem;background:#8e44ad;color:#fff;border-color:#8e44ad;" title="Add Signature">
                <i class="fas fa-pen-nib"></i>
              </button>
              <button onclick="Certificates.deleteCert('${c._id}')" class="btn" style="padding:4px 10px;font-size:.78rem;background:#dc3545;color:#fff;border-color:#dc3545;" title="Delete">
                <i class="fas fa-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `).join('');

      // Pagination
      const pages = data.pages || 1;
      const pag = document.getElementById('cert-pagination');
      if (pag) {
        pag.innerHTML = `
          <span>${data.total} certificate${data.total !== 1 ? 's' : ''}</span>
          <div style="display:flex;gap:6px;">
            ${page > 1 ? `<button onclick="Certificates.load(${page - 1})" class="btn btn-secondary" style="padding:4px 10px;font-size:.78rem;">‹ Prev</button>` : ''}
            <span style="padding:4px 8px;">Page ${page} of ${pages}</span>
            ${page < pages ? `<button onclick="Certificates.load(${page + 1})" class="btn btn-secondary" style="padding:4px 10px;font-size:.78rem;">Next ›</button>` : ''}
          </div>`;
      }
    } catch (err) {
      if (tbody) tbody.innerHTML = `<tr><td colspan="7" style="padding:20px;text-align:center;color:#dc3545;">Error: ${err.message}</td></tr>`;
    }
  }

  function debounceLoad() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => load(1), 350);
  }

  // ── Modal ────────────────────────────────────────────────────────────────

  function openNew() {
    baptismTranslations = EMPTY_TRANSLATIONS();
    selectedMemberBirthDates = { primary: '', secondary: '' };
    selectedMemberNames = { primary: '', secondary: '' };
    existingMarriageDetails = {};
    memberResultsById = new Map();
    document.getElementById('cert-edit-id').value = '';
    document.getElementById('cert-modal-title').innerHTML = '<i class="fas fa-certificate"></i> New Certificate';
    document.getElementById('cert-type').value = '';
    document.getElementById('cert-language').value = 'bilingual';
    document.getElementById('cert-entry-language').value = 'english';
    document.getElementById('cert-member-search').value = '';
    document.getElementById('cert-primary-member-id').value = '';
    document.getElementById('cert-member2-search').value = '';
    document.getElementById('cert-secondary-member-id').value = '';
    document.getElementById('cert-event-date').value = '';
    document.getElementById('cert-dob').value = '';
    document.getElementById('cert-groom-baptism-cert').value = '';
    document.getElementById('cert-bride-baptism-cert').value = '';
    [1, 2, 3].forEach(index => { document.getElementById(`cert-banns-${index}`).value = ''; });
    document.getElementById('cert-officiant').value = '';
    document.getElementById('cert-godparents').value = '';
    document.getElementById('cert-witnesses').value = '';
    document.getElementById('cert-notes').value = '';
    document.getElementById('cert-fee').value = '0';
    document.getElementById('cert-modal-error').style.display = 'none';
    document.getElementById('cert-secondary-member-row').style.display = 'none';
    document.getElementById('cert-godparents-row').style.display = 'none';
    showTranslation('english');
    updateFormLanguage();
    document.getElementById('cert-modal').style.display = 'flex';
  }

  async function openEdit(id) {
    try {
      memberResultsById = new Map();
      const res  = await fetch(`${API}/api/certificates/${id}`, { headers: authHeaders() });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      const c = data.data;
      const details = c.baptismDetails || {};
      const marriage = c.marriageDetails || {};
      existingMarriageDetails = marriage;
      const english = details.translations?.english || {};
      const tigrinya = details.translations?.tigrinya || {};
      baptismTranslations = EMPTY_TRANSLATIONS();
      baptismTranslations.english = {
        child: {
          ...baptismTranslations.english.child,
          ...(english.child || {}),
          fullName: english.child?.fullName || details.child?.fullName || memberName(c.primaryMember),
          baptismName: english.child?.baptismName || details.child?.baptismName || '',
          birthPlace: english.child?.birthPlace || details.child?.birthPlace || '',
          nationality: english.child?.nationality || details.child?.nationality || ''
        },
        parents: {
          ...baptismTranslations.english.parents,
          ...(english.parents || {}),
          fatherName: english.parents?.fatherName || details.parents?.fatherName || '',
          motherName: english.parents?.motherName || details.parents?.motherName || ''
        },
        godparents: { name: english.godparents?.name || details.godparents?.godfather?.name || details.godparents?.godmother?.name || c.godparents?.[0] || '' },
        confessionFather: { name: english.confessionFather?.name || details.confessionFather?.name || c.officiant || '' }
      };
      baptismTranslations.tigrinya = {
        child: { ...baptismTranslations.tigrinya.child, ...(tigrinya.child || {}) },
        parents: { ...baptismTranslations.tigrinya.parents, ...(tigrinya.parents || {}) },
        godparents: { ...baptismTranslations.tigrinya.godparents, ...(tigrinya.godparents || {}) },
        confessionFather: { ...baptismTranslations.tigrinya.confessionFather, ...(tigrinya.confessionFather || {}) }
      };
      selectedMemberBirthDates = {
        primary: marriage.groom?.birthDate ? new Date(marriage.groom.birthDate).toISOString().substring(0, 10) : '',
        secondary: marriage.bride?.birthDate ? new Date(marriage.bride.birthDate).toISOString().substring(0, 10) : ''
      };
      selectedMemberNames = {
        primary: memberName(c.primaryMember),
        secondary: c.secondaryMember ? memberName(c.secondaryMember) : ''
      };

      document.getElementById('cert-edit-id').value = c._id;
      document.getElementById('cert-modal-title').innerHTML = '<i class="fas fa-edit"></i> Edit Certificate';
      document.getElementById('cert-type').value = c.type || '';
      document.getElementById('cert-member-search').value = memberName(c.primaryMember);
      document.getElementById('cert-primary-member-id').value = c.primaryMember?._id || '';
      document.getElementById('cert-member2-search').value = c.secondaryMember ? memberName(c.secondaryMember) : '';
      document.getElementById('cert-secondary-member-id').value = c.secondaryMember?._id || '';
      document.getElementById('cert-event-date').value = c.eventDate ? c.eventDate.substring(0, 10) : '';
      document.getElementById('cert-dob').value = details.child?.dob ? new Date(details.child.dob).toISOString().substring(0, 10) : '';
      document.getElementById('cert-officiant').value = c.officiant || '';
      document.getElementById('cert-godparents').value = (c.godparents || []).join(', ');
      document.getElementById('cert-witnesses').value = (c.witnesses || []).join(', ');
      document.getElementById('cert-notes').value = c.notes || '';
      document.getElementById('cert-fee').value = c.fee || 0;
      document.getElementById('cert-groom-baptism-cert').value = marriage.groom?.baptismCert || '';
      document.getElementById('cert-bride-baptism-cert').value = marriage.bride?.baptismCert || '';
      (marriage.ceremony?.bannsPublished || []).slice(0, 3).forEach((date, index) => {
        document.getElementById(`cert-banns-${index + 1}`).value = date ? new Date(date).toISOString().substring(0, 10) : '';
      });
      document.getElementById('cert-language').value = c.language || 'bilingual';
      document.getElementById('cert-entry-language').value = c.language === 'tigrinya' ? 'tigrinya' : 'english';
      document.getElementById('cert-modal-error').style.display = 'none';
      onTypeChange();
      showTranslation(selectedLanguage());
      updateFormLanguage();
      document.getElementById('cert-modal').style.display = 'flex';
    } catch (err) {
      alert('Error loading certificate: ' + err.message);
    }
  }

  function closeModal() {
    document.getElementById('cert-modal').style.display = 'none';
    document.getElementById('cert-member-results').style.display = 'none';
    document.getElementById('cert-member2-results').style.display = 'none';
  }

  function onTypeChange() {
    const type = document.getElementById('cert-type').value;
    document.getElementById('cert-secondary-member-row').style.display = type === 'marriage' ? '' : 'none';
    updateFormLanguage();
  }

  function onLanguageChange() {
    saveVisibleTranslation();
    const language = document.getElementById('cert-language').value;
    if (language === 'english' || language === 'tigrinya') {
      document.getElementById('cert-entry-language').value = language;
    }
    updateFormLanguage();
  }

  function onEntryLanguageChange() {
    saveVisibleTranslation();
    updateFormLanguage();
  }

  // ── Member search ────────────────────────────────────────────────────────

  async function searchMember(query, which) {
    const resultsId = which === 'primary' ? 'cert-member-results' : 'cert-member2-results';
    const hiddenId  = which === 'primary' ? 'cert-primary-member-id' : 'cert-secondary-member-id';
    const results   = document.getElementById(resultsId);
    if (!results) return;
    if (query !== selectedMemberNames[which]) {
      document.getElementById(hiddenId).value = '';
      selectedMemberNames[which] = '';
      selectedMemberBirthDates[which] = '';
      updateFormLanguage();
    }

    if (query.length < 2) { results.style.display = 'none'; return; }

    try {
      const res  = await fetch(`${API}/api/members?search=${encodeURIComponent(query)}&limit=10`, { headers: authHeaders() });
      const data = await res.json();
      const list = data.list || data.members || data.data || [];

      if (!list.length) { results.style.display = 'none'; return; }
      memberResultsById = new Map();
      list.forEach(member => memberResultsById.set(String(member._id), member));

      results.innerHTML = list.map(m => `
        <div onclick="Certificates.selectMember('${m._id}', '${m.firstName} ${m.lastName || ''}', '${which}', '${m.dob || ''}')"
          style="padding:8px 12px;cursor:pointer;border-bottom:1px solid #eee;font-size:.85rem;"
          onmouseover="this.style.background='#f5f5f5'" onmouseout="this.style.background=''">
          <strong>${m.firstName} ${m.lastName || ''}</strong>
          <span style="color:#888;font-size:.78rem;margin-left:6px;">${m.memberNumber || ''}</span>
        </div>`).join('');
      results.style.display = 'block';
    } catch (e) {
      results.style.display = 'none';
    }
  }

  function selectMember(id, name, which, dob = '') {
    const member = memberResultsById.get(String(id));
    const memberDob = member?.dob || dob;
    const searchId  = which === 'primary' ? 'cert-member-search'  : 'cert-member2-search';
    const hiddenId  = which === 'primary' ? 'cert-primary-member-id' : 'cert-secondary-member-id';
    const resultsId = which === 'primary' ? 'cert-member-results' : 'cert-member2-results';
    document.getElementById(searchId).value  = name;
    document.getElementById(hiddenId).value  = id;
    document.getElementById(resultsId).style.display = 'none';
    selectedMemberNames[which] = name;
    selectedMemberBirthDates[which] = memberDob ? new Date(memberDob).toISOString().substring(0, 10) : '';
    if (which === 'primary' && document.getElementById('cert-type').value === 'baptism') {
      if (memberDob) document.getElementById('cert-dob').value = new Date(memberDob).toISOString().substring(0, 10);
      baptismTranslations.english.child.fullName = name;
      if (member?.birthPlace) baptismTranslations.english.child.birthPlace = member.birthPlace;
    }
    updateFormLanguage();
    if (which === 'primary' && document.getElementById('cert-type').value === 'baptism' && selectedLanguage() === 'english') showTranslation('english');
  }

  // ── Save ─────────────────────────────────────────────────────────────────

  async function save() {
    const errEl = document.getElementById('cert-modal-error');
    errEl.style.display = 'none';
    saveVisibleTranslation();

    const type          = document.getElementById('cert-type').value;
    const primaryMember = document.getElementById('cert-primary-member-id').value;
    const eventDate     = document.getElementById('cert-event-date').value;
    const language      = document.getElementById('cert-language').value;

    if (!type)          { errEl.textContent = 'Please select a certificate type.'; errEl.style.display = ''; return; }
    if (!primaryMember) { errEl.textContent = 'Please select a primary member.';   errEl.style.display = ''; return; }
    if (!eventDate)     { errEl.textContent = 'Please enter the event date.';       errEl.style.display = ''; return; }
    const parsedEventDate = new Date(`${eventDate}T00:00:00`);
    if (!isValidDateInput(eventDate)) {
      errEl.textContent = 'Please enter a valid event date.';
      errEl.style.display = '';
      return;
    }
    if (type === 'marriage' && !document.getElementById('cert-secondary-member-id').value) {
      errEl.textContent = 'Please select the second member for the marriage certificate.';
      errEl.style.display = '';
      return;
    }

    let baptismDetails;
    let marriageDetails;
    if (type === 'marriage') {
      const groomBirthDate = selectedMemberBirthDates.primary;
      const brideBirthDate = selectedMemberBirthDates.secondary;
      if (!groomBirthDate || !brideBirthDate) {
        errEl.textContent = 'Both members must have a date of birth on their member record.';
        errEl.style.display = '';
        return;
      }
      const getAgeAtEvent = birthDate => {
        const birth = new Date(`${birthDate}T00:00:00`);
        let age = parsedEventDate.getFullYear() - birth.getFullYear();
        if (
          parsedEventDate.getMonth() < birth.getMonth()
          || (parsedEventDate.getMonth() === birth.getMonth() && parsedEventDate.getDate() < birth.getDate())
        ) age -= 1;
        return age;
      };
      const groomAge = getAgeAtEvent(groomBirthDate);
      const brideAge = getAgeAtEvent(brideBirthDate);
      if (groomAge < 18 || brideAge < 18) {
        errEl.textContent = 'Both people must be at least 18 on the marriage date.';
        errEl.style.display = '';
        return;
      }
      const groomBaptismCert = document.getElementById('cert-groom-baptism-cert').value.trim();
      const brideBaptismCert = document.getElementById('cert-bride-baptism-cert').value.trim();
      if (!groomBaptismCert || !brideBaptismCert) {
        errEl.textContent = 'Enter the baptism certificate number for both people.';
        errEl.style.display = '';
        return;
      }
      const bannsPublished = [1, 2, 3].map(index => document.getElementById(`cert-banns-${index}`).value);
      if (bannsPublished.some(date => !isValidDateInput(date))) {
        errEl.textContent = 'Enter all three valid marriage banns publication dates.';
        errEl.style.display = '';
        return;
      }
      const witnesses = document.getElementById('cert-witnesses').value.split(',').map(name => name.trim()).filter(Boolean);
      if (witnesses.length < 2) {
        errEl.textContent = 'Enter at least two witnesses, separated by commas.';
        errEl.style.display = '';
        return;
      }
      marriageDetails = {
        ...existingMarriageDetails,
        groom: {
          ...(existingMarriageDetails.groom || {}),
          fullName: document.getElementById('cert-member-search').value.trim(),
          birthDate: groomBirthDate,
          age: groomAge,
          baptismCert: groomBaptismCert
        },
        bride: {
          ...(existingMarriageDetails.bride || {}),
          fullName: document.getElementById('cert-member2-search').value.trim(),
          birthDate: brideBirthDate,
          age: brideAge,
          baptismCert: brideBaptismCert
        },
        ceremony: {
          ...(existingMarriageDetails.ceremony || {}),
          bannsPublished
        },
        civil: existingMarriageDetails.civil || {}
      };
    }

    if (type === 'baptism') {
      const requiredLanguages = language === 'bilingual' ? ['english', 'tigrinya'] : [language];
      const requiredFields = [
        ['child', 'fullName', 'Name'],
        ['child', 'baptismName', 'Baptismal name'],
        ['child', 'birthPlace', 'Place of birth'],
        ['child', 'nationality', 'Nationality'],
        ['parents', 'fatherName', 'Father’s name'],
        ['parents', 'motherName', 'Mother’s name'],
        ['godparents', 'name', 'Godfather or godmother name'],
        ['confessionFather', 'name', 'Confession priest']
      ];
      for (const requiredLanguage of requiredLanguages) {
        const missing = requiredFields.find(([section, field]) =>
          !baptismTranslations[requiredLanguage][section][field].trim()
        );
        if (missing) {
          const languageName = requiredLanguage === 'english' ? 'English' : 'Tigrinya';
          errEl.textContent = `Enter ${missing[2]} in ${languageName}.`;
          errEl.style.display = '';
          return;
        }
      }

      const dob = document.getElementById('cert-dob').value;
      const parsedDob = new Date(`${dob}T00:00:00`);
      if (!isValidDateInput(dob)) {
        errEl.textContent = 'Please enter a valid date of birth.';
        errEl.style.display = '';
        return;
      }
      if (parsedDob > new Date(`${eventDate}T23:59:59`)) {
        errEl.textContent = 'Date of birth cannot be after the baptism date.';
        errEl.style.display = '';
        return;
      }
      let baptismAge = parsedEventDate.getFullYear() - parsedDob.getFullYear();
      if (
        parsedEventDate.getMonth() < parsedDob.getMonth()
        || (parsedEventDate.getMonth() === parsedDob.getMonth() && parsedEventDate.getDate() < parsedDob.getDate())
      ) baptismAge -= 1;

      const english = baptismTranslations.english;
      baptismDetails = {
        child: {
          fullName: english.child.fullName || document.getElementById('cert-member-search').value.trim(),
          baptismName: english.child.baptismName,
          dob,
          age: baptismAge,
          birthPlace: english.child.birthPlace,
          nationality: english.child.nationality
        },
        parents: {
          fatherName: english.parents.fatherName,
          motherName: english.parents.motherName
        },
        godparents: {
          godfather: { name: english.godparents.name },
          godmother: { name: '' }
        },
        confessionFather: { name: english.confessionFather.name },
        translations: baptismTranslations
      };
    }

    const body = {
      type, primaryMember, eventDate,
      secondaryMember: document.getElementById('cert-secondary-member-id').value || undefined,
      language,
      officiant: type === 'baptism'
        ? baptismTranslations.english.confessionFather.name
        : document.getElementById('cert-officiant').value.trim(),
      godparents: type === 'baptism'
        ? [baptismTranslations.english.godparents.name].filter(Boolean)
        : document.getElementById('cert-godparents').value.split(',').map(s => s.trim()).filter(Boolean),
      witnesses:  type === 'baptism' ? [] : document.getElementById('cert-witnesses').value.split(',').map(s => s.trim()).filter(Boolean),
      notes:      type === 'baptism' ? '' : document.getElementById('cert-notes').value.trim(),
      fee:        type === 'baptism' ? 0 : parseFloat(document.getElementById('cert-fee').value) || 0,
      ...(baptismDetails ? { baptismDetails } : {}),
      ...(marriageDetails ? { marriageDetails } : {})
    };

    const editId = document.getElementById('cert-edit-id').value;
    const btn    = document.getElementById('cert-save-btn');
    const labels = FORM_LABELS[selectedLanguage()];
    btn.disabled = true; btn.textContent = labels.saving;

    try {
      const url    = editId ? `${API}/api/certificates/${editId}` : `${API}/api/certificates`;
      const method = editId ? 'PUT' : 'POST';
      const res    = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(body) });
      const data   = await res.json();
      if (!data.success) throw new Error(data.error);

      closeModal();
      load(currentPage);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = '';
    } finally {
      btn.disabled = false; btn.textContent = FORM_LABELS[selectedLanguage()].save;
    }
  }

  // ── Actions ──────────────────────────────────────────────────────────────

  async function downloadPDF(id, certNo) {
    const token = window.authSystem?.getToken() || localStorage.getItem('authToken') || localStorage.getItem('token') || '';
    const url   = `${API}/api/certificates/${id}/pdf`;
    try {
      const res  = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('PDF generation failed');
      const blob = await res.blob();
      const a    = document.createElement('a');
      a.href     = URL.createObjectURL(blob);
      a.download = `${certNo || 'certificate'}.pdf`;
      a.click();
      URL.revokeObjectURL(a.href);
      load(currentPage); // refresh status
    } catch (err) {
      alert('Error downloading PDF: ' + err.message);
    }
  }

  async function sign(id) {
    const title = prompt('Enter your title for this signature (e.g. Pastor, Secretary):');
    if (!title) return;
    try {
      const res  = await fetch(`${API}/api/certificates/${id}/sign`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ title })
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      load(currentPage);
    } catch (err) {
      alert('Error signing: ' + err.message);
    }
  }

  async function deleteCert(id) {
    if (!confirm('Delete this certificate? This cannot be undone.')) return;
    try {
      const res  = await fetch(`${API}/api/certificates/${id}`, { method: 'DELETE', headers: authHeaders() });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      load(currentPage);
    } catch (err) {
      alert('Error deleting: ' + err.message);
    }
  }

  // ── Init ─────────────────────────────────────────────────────────────────

  function init() {
    load(1);
    // Close dropdowns on outside click
    document.addEventListener('click', e => {
      if (!e.target.closest('#cert-member-search'))  document.getElementById('cert-member-results')?.style && (document.getElementById('cert-member-results').style.display = 'none');
      if (!e.target.closest('#cert-member2-search')) document.getElementById('cert-member2-results')?.style && (document.getElementById('cert-member2-results').style.display = 'none');
    });
  }

  return { init, load, debounceLoad, openNew, openEdit, closeModal, onTypeChange, onLanguageChange, onEntryLanguageChange, searchMember, selectMember, save, downloadPDF, sign, deleteCert };
})();

window.loadCertificates = function () {
  Certificates.init();
};
