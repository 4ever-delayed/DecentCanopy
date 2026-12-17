/**
 * data-layer.js — Shared client-side data access module
 * DecentCanopy · v0.1
 * Extracted from TheJollyLaMa/TheGreenTeaParty
 *
 * Loads and normalises project data through mode-specific adapters.
 */

/* global window, GTPDataAdapterInterface, GTPMockDataAdapter, GTPArtizenDataAdapter, GTPAppDataAdapter, GTPModeRouter, GTPAppState */

var GTPData = (function () {
  'use strict';

  // ---- Schema ------------------------------------------------------------------

  var REQUIRED_PROJECT_FIELDS = ['id', 'name', 'track', 'status', 'raised', 'goal'];
  var REQUIRED_ASSOCIATION_FIELDS = ['source', 'target'];
  var FRESHNESS_WINDOW_DAYS = 30;
  var AT_RISK_STALE_DAYS = 21;

  // ---- Internal state ----------------------------------------------------------

  var _projects = [];
  var _associations = [];
  var _activity = [];
  var _loadPromise = null;
  var _modeInfo = null;
  var _adapter = null;
  var _adapterMetrics = { availableFunds: 0, placeholder: false, reason: '' };

  // ---- Shared filter state -----------------------------------------------------

  var filterState = { track: 'all', status: 'all', search: '' };
  var _filterListeners = [];

  function getFilterState() {
    return { track: filterState.track, status: filterState.status, search: filterState.search };
  }

  function onFilterChange(fn) {
    if (typeof fn === 'function') _filterListeners.push(fn);
  }

  function setFilter(key, value) {
    filterState[key] = value;
    var snapshot = { track: filterState.track, status: filterState.status, search: filterState.search };
    _filterListeners.forEach(function (fn) { fn(snapshot); });
  }

  // ---- Validation & normalisation ----------------------------------------------

  function validateProject(raw, index) {
    var missing = REQUIRED_PROJECT_FIELDS.filter(function (f) { return !(f in raw); });
    if (missing.length) {
      console.warn('[GTPData] projects[' + index + '] missing required fields: ' + missing.join(', '), raw);
      return false;
    }
    if ((raw.raised !== null && typeof raw.raised !== 'number') || (raw.goal !== null && typeof raw.goal !== 'number')) {
      console.warn('[GTPData] projects[' + index + '] raised/goal must be numbers or null (unavailable)', raw);
      return false;
    }
    if (!raw.id || typeof raw.id !== 'string') {
      console.warn('[GTPData] projects[' + index + '] id must be a non-empty string', raw);
      return false;
    }
    return true;
  }

  function normalizeProject(raw, index) {
    if (!validateProject(raw, index)) return null;
    return {
      id: raw.id,
      name: String(raw.name || '(Unnamed)'),
      track: String(raw.track || 'Unknown'),
      status: String(raw.status || 'curation'),
      raised: raw.raised === null ? null : Number(raw.raised) || 0,
      goal: raw.goal === null ? null : Number(raw.goal) || 0,
      season: raw.season != null ? Number(raw.season) : null,
      seasonTitle: raw.seasonTitle || raw.track || null,
      phase: raw.phase || null,
      round: raw.round || null,
      fundingOutcome: raw.fundingOutcome || null,
      communityRaised: typeof raw.communityRaised === 'number' ? raw.communityRaised : null,
      matchFunding: typeof raw.matchFunding === 'number' ? raw.matchFunding : null,
      artifactSales: typeof raw.artifactSales === 'number' ? raw.artifactSales : null,
      lastUpdate: raw.lastUpdate || null,
      publicUpdate: raw.publicUpdate || raw.lastUpdate || null,
      stewards: Number(raw.stewards) || 0,
      description: String(raw.description || ''),
      repoUrl: raw.repoUrl || null,
      artizenUrl: raw.artizenUrl || null,
      nextAction: raw.nextAction || null,
      location: raw.location || null,
      kind: String(raw.kind || 'project'),
      dataState: raw.dataState || null,
      sourceLabel: raw.sourceLabel || null,
      available: typeof raw.available === 'number' ? raw.available : null,
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
      image: raw.image || null,
      imageSource: raw.imageSource || null,
      creator: raw.creator || null,
      slug: raw.slug || null,
      facets: Array.isArray(raw.facets) ? raw.facets.map(String) : [],
      websiteUrl: raw.websiteUrl || null,
      curatedLinks: Array.isArray(raw.curatedLinks) ? raw.curatedLinks.slice() : [],
      artizenPageUrl: raw.artizenPageUrl || null,
      publicStats: raw.publicStats || null,
      financialCapture: raw.financialCapture || null,
      financialCaptures: raw.financialCaptures || null,
      curationNote: raw.curationNote || null,
      artizenProfile: raw.artizenProfile || null,
      funding: raw.funding || null,
      projectDetails: raw.projectDetails || null,
      agencyDetails: raw.agencyDetails || null,
      officeProject: raw.officeProject || null,
      participationEvents: Array.isArray(raw.participationEvents) ? raw.participationEvents.slice() : [],
      importCoverage: raw.importCoverage || null,
      publicWallet: raw.publicWallet || null,
      sharedLocation: raw.sharedLocation || null,
      communityVerification: raw.communityVerification || null,
      github: raw.github || null,
      contract: raw.contract || null,
      ...(raw.contract && raw.linkedIdentity ? {linkedIdentity:raw.linkedIdentity} : {}),
      ledgerReview: raw.ledgerReview || null,
      generatedAt: raw.generatedAt || null,
      creatorRecord: raw.creatorRecord || null,
      creatorCid: raw.creatorCid || null,
      creatorProjectKey: raw.creatorProjectKey || null,
      creatorFundingKey: raw.creatorFundingKey || null,
      creatorFundKey: raw.creatorFundKey || null,
      creatorDraft: Boolean(raw.creatorDraft)
    };
  }

  function validateAssociation(raw, index) {
    var missing = REQUIRED_ASSOCIATION_FIELDS.filter(function (f) { return !(f in raw) || !raw[f]; });
    if (missing.length) {
      console.warn('[GTPData] associations[' + index + '] missing fields: ' + missing.join(', '), raw);
      return false;
    }
    return true;
  }

  function normalizeAssociation(raw, index) {
    if (!validateAssociation(raw, index)) return null;
    return {
      source: String(raw.source),
      target: String(raw.target),
      type: String(raw.type || 'collaboration'),
      sourceLabel: raw.sourceLabel || null,
      note: raw.note || null,
      relationshipState: raw.relationshipState || null,
      evidence: Array.isArray(raw.evidence) ? raw.evidence.slice() : [],
      ...(Array.isArray(raw.claimedBy) ? {claimedBy:raw.claimedBy.slice()} : {}),
      reviewedAt: raw.reviewedAt || null,
      offer: raw.offer || null,
      need: raw.need || null,
      nextTest: raw.nextTest || null,
      seasonNumbers: Array.isArray(raw.seasonNumbers) ? raw.seasonNumbers.slice() : [],
      createdAt: raw.createdAt || null,
      records: Number(raw.records) || 1,
      decentClaim: ['claimed', 'mutual', 'ledger'].indexOf(raw.decentClaim) >= 0 ? raw.decentClaim : null
    };
  }

  function normalizeActivity(raw, index) {
    if (!raw.type || !raw.date) {
      console.warn('[GTPData] activity[' + index + '] missing type or date', raw);
      return null;
    }
    return {
      type: String(raw.type),
      title: String(raw.title || ''),
      amount: typeof raw.amount === 'number' ? raw.amount : null,
      date: String(raw.date),
      projectId: raw.projectId || null
    };
  }

  function createAdapter(basePath) {
    _modeInfo = GTPModeRouter.getModeInfo(window.location);
    var canopy = new URLSearchParams(window.location.search).get('canopy');
    if (canopy === 'agency') {
      _modeInfo = { mode: 'agency', source: 'curated-repository-map', label: 'DecentAgency map', isPrototype: false, isApp: false };
      return GTPDataAdapterInterface.assertAdapter(window.GTPAgencyDataAdapter.create({ basePath: basePath }), 'agency');
    }
    if (canopy === 'creators' || canopy === 'radar' || canopy === 'green-tea' || (!canopy && _modeInfo.mode === 'prototype')) {
      // Active views are built from creator publications and public planning data.
      // Don't require the archived site (or its financial capture) just to show a project.
      _modeInfo = { mode: 'creators', source: 'creator-publications', label: 'Decent Creators', isApp: false, isPrototype: false };
      return { getProjects: () => [], getAssociations: () => [], getActivity: () => [], getMetrics: () => ({}) };
    }
    if (canopy === 'artizen') {
      _modeInfo = {
        mode: 'artizen',
        source: 'artizen-public-index',
        label: 'Artizen Canopy',
        isPrototype: false,
        isApp: false
      };
    }
    var appState = typeof GTPAppState !== 'undefined' ? GTPAppState : null;

    var adapter = _modeInfo.mode === 'artizen'
      ? GTPArtizenDataAdapter.create({ basePath: basePath })
      : _modeInfo.mode === 'app'
        ? GTPAppDataAdapter.create({ basePath: basePath, appState: appState })
        : GTPMockDataAdapter.create({ basePath: basePath });

    return GTPDataAdapterInterface.assertAdapter(adapter, _modeInfo.mode);
  }

  // ---- Data loading ------------------------------------------------------------

  function load(basePath) {
    basePath = basePath || '';
    if (_loadPromise) return _loadPromise;

    _adapter = createAdapter(basePath);

    _loadPromise = Promise.all([
      _adapter.getProjects(),
      _adapter.getAssociations(),
      _adapter.getActivity(),
      _adapter.getMetrics()
    ]).then(async function (data) {
      var rawProjects = data[0];
      var rawAssociations = data[1];
      var rawActivity = data[2];
      _adapterMetrics = data[3] || _adapterMetrics;
      if (window.DecentENS?.loadPublication) {
        try { await window.DecentENS.loadPublication(); }
        catch (error) { console.warn('[Canopy ENS] Publication snapshot unavailable; retaining existing project data.', error); }
      }

      if (!Array.isArray(rawProjects)) throw new Error('[GTPData] adapter.getProjects() must return an array');
      if (!Array.isArray(rawAssociations)) throw new Error('[GTPData] adapter.getAssociations() must return an array');
      if (!Array.isArray(rawActivity)) rawActivity = [];

      if (_modeInfo.mode === 'creators' && window.CanopyParticipation) {
        var localData = window.CanopyParticipation.overlay({
          projects: rawProjects, associations: rawAssociations, activity: rawActivity
        });
        rawProjects = localData.projects;
        rawAssociations = localData.associations;
        rawActivity = localData.activity;
      }
      if (_modeInfo.mode === 'creators' && window.DecentCreators) {
        var creatorData = await window.DecentCreators.overlay({ projects: rawProjects, associations: rawAssociations, activity: rawActivity });
        rawProjects = creatorData.projects;
        rawAssociations = creatorData.associations;
      }
      if (_modeInfo.mode === 'artizen' && window.ArtizenFinancials) {
        try {
          var capture = await fetch(basePath + 'data/artizen-comprehensive-capture.json');
          if (!capture.ok) throw new Error('Archive capture HTTP ' + capture.status);
          var historical = window.ArtizenFinancials.applyComprehensive({ projects: rawProjects, associations: rawAssociations }, await capture.json());
          rawProjects = historical.projects;
          rawAssociations = historical.associations;
        } catch (err) {
          console.warn('[Artizen archive] Supplement unavailable; retaining frozen graph.', err);
          _adapterMetrics.captureWarning = 'Supplementary financial capture unavailable.';
        }
      }

      var canopy = new URLSearchParams(window.location.search).get('canopy');
      if (_modeInfo.mode === 'creators') {
        var members = rawProjects.filter(function (project) {
          return Boolean(project.creatorRecord) || (typeof project.id === 'string' && (project.id.startsWith('local-creator:') ||
            project.kind === 'project' && project.officeProject && project.id === 'office-project:' + project.officeProject.id));
        });
        var memberIds = new Set(members.map(p => p.id));
        var resources = new Set(rawAssociations.filter(e => memberIds.has(e.source) && ['contract-link','repository-link'].includes(e.type)).map(e => e.target));
        rawProjects = rawProjects.filter(p => memberIds.has(p.id) || resources.has(p.id) &&
          (p.kind === 'repository' && p.id === 'github-repo:' + p.github?.fullName ||
           p.kind === 'contract' && p.contract?.chainId === 8453 && p.id === 'evm-contract:8453:' + p.contract.address));
        var visibleIds = new Set(rawProjects.map(function (project) { return project.id; }));
        rawAssociations = rawAssociations.filter(function (edge) {
          return visibleIds.has(edge.source) && visibleIds.has(edge.target);
        });
        rawActivity = rawActivity.filter(function (entry) { return visibleIds.has(entry.projectId); });
      }

      _projects = rawProjects
        .map(function (p, i) { return normalizeProject(p, i); })
        .filter(Boolean);

      _associations = rawAssociations
        .map(function (a, i) { return normalizeAssociation(a, i); })
        .filter(Boolean);

      var knownIds = new Set(_projects.map(function (p) { return p.id; }));
      _associations.forEach(function (a, i) {
        if (!knownIds.has(a.source)) {
          console.warn('[GTPData] associations[' + i + '].source "' + a.source + '" does not match any project id');
        }
        if (!knownIds.has(a.target)) {
          console.warn('[GTPData] associations[' + i + '].target "' + a.target + '" does not match any project id');
        }
      });

      _activity = rawActivity
        .map(function (entry, i) { return normalizeActivity(entry, i); })
        .filter(Boolean);

      return { projects: _projects, associations: _associations, activity: _activity };
    }).catch(function (err) {
      _loadPromise = null;
      return Promise.reject(err);
    });

    return _loadPromise;
  }

  // ---- Selectors ---------------------------------------------------------------

  function getProjects() { return _projects.slice(); }
  async function refreshAgency() {
    if (_modeInfo?.mode !== 'agency') throw new Error('Agency refresh requires the Agency map.');
    const response = await fetch('data/agency-map.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Agency map refresh failed (HTTP ${response.status}).`);
    const graph = window.GTPAgencyDataAdapter.transform(await response.json());
    const projects = graph.projects.map(normalizeProject);
    const associations = graph.associations.map(normalizeAssociation);
    const changed = JSON.stringify([projects, associations]) !== JSON.stringify([_projects, _associations]);
    if (changed) {
      _projects = projects; _associations = associations; _adapterMetrics = graph.metrics;
    }
    return changed;
  }
  function getAssociations() { return _associations.slice(); }
  function getActivity() { return _activity.slice(); }
  function getModeInfo() { return _modeInfo ? Object.assign({}, _modeInfo) : GTPModeRouter.getModeInfo(window.location); }
  function getAdapterMetrics() {
    return {
      availableFunds: _adapterMetrics.availableFunds === null ? null : Number(_adapterMetrics.availableFunds) || 0,
      placeholder: !!_adapterMetrics.placeholder,
      reason: _adapterMetrics.reason || '',
      source: _adapterMetrics.source || '',
      generatedAt: _adapterMetrics.generatedAt || null,
      sourceCounts: _adapterMetrics.sourceCounts || null,
      dataNotes: Array.isArray(_adapterMetrics.dataNotes) ? _adapterMetrics.dataNotes.slice() : []
    };
  }

  function getProjectById(id) {
    return _projects.find(function (p) { return p.id === id; }) || null;
  }

  function getNeighborIds(id) {
    return _associations
      .filter(function (a) { return a.source === id || a.target === id; })
      .map(function (a) { return a.source === id ? a.target : a.source; });
  }

  function buildAdjacency() {
    var adj = {};
    _projects.forEach(function (p) { adj[p.id] = new Set(); });
    _associations.forEach(function (a) {
      if (adj[a.source]) adj[a.source].add(a.target);
      if (adj[a.target]) adj[a.target].add(a.source);
    });
    return adj;
  }

  function getTotals(projects) {
    var list = projects || _projects;
    var raised = 0;
    var goal = 0;
    list.forEach(function (p) {
      raised += p.raised;
      goal += p.goal;
    });
    return { raised: raised, goal: goal };
  }

  function getStatusCounts(projects) {
    var list = projects || _projects;
    var counts = {};
    list.forEach(function (p) {
      counts[p.status] = (counts[p.status] || 0) + 1;
    });
    return counts;
  }

  function getMetrics(projects) {
    var allTotals = getTotals(_projects);
    var totalStewards = _projects.reduce(function (sum, project) { return sum + project.stewards; }, 0);
    var activeProjects = _projects.filter(function (project) {
      return project.status === 'competition' || project.status === 'funded';
    }).length;
    var adapterMetrics = getAdapterMetrics();

    return {
      totalRaised: allTotals.raised,
      availableFunds: adapterMetrics.availableFunds,
      activeProjects: activeProjects,
      totalStewards: totalStewards,
      placeholder: adapterMetrics.placeholder,
      reason: adapterMetrics.reason
    };
  }

  function getFilterOptions() {
    var tracks = [];
    var statuses = [];
    var locations = [];
    var kinds = [];
    var seenTracks = {}, seenStatuses = {}, seenLocations = {}, seenKinds = {};
    _projects.forEach(function (p) {
      if (p.track && !seenTracks[p.track]) { seenTracks[p.track] = 1; tracks.push(p.track); }
      if (p.status && !seenStatuses[p.status]) { seenStatuses[p.status] = 1; statuses.push(p.status); }
      if (p.location && !seenLocations[p.location]) { seenLocations[p.location] = 1; locations.push(p.location); }
      if (p.kind && !seenKinds[p.kind]) { seenKinds[p.kind] = 1; kinds.push(p.kind); }
    });
    return {
      tracks: tracks.sort(),
      statuses: statuses.sort(),
      locations: locations.sort(),
      kinds: kinds.sort()
    };
  }

  function filterProjects(state) {
    var s = state || filterState;
    var search = (s.search || '').trim().toLowerCase();
    return _projects.filter(function (p) {
      if (s.track && s.track !== 'all' && p.track !== s.track && p.kind !== s.track) return false;
      if (s.status && s.status !== 'all' && p.status !== s.status) return false;
      if (search) {
        var haystack = [
          p.name,
          p.description,
          p.creator,
          p.track,
          p.seasonTitle,
          p.phase,
          p.fundingOutcome
        ].filter(Boolean).join(' ').toLowerCase();
        haystack += ' ' + p.tags.concat(p.facets).join(' ').toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    });
  }

  return {
    load: load,
    refreshAgency: refreshAgency,
    getProjects: getProjects,
    getAssociations: getAssociations,
    getActivity: getActivity,
    getModeInfo: getModeInfo,
    getAdapterMetrics: getAdapterMetrics,

    getProjectById: getProjectById,
    getNeighborIds: getNeighborIds,
    buildAdjacency: buildAdjacency,

    getTotals: getTotals,
    getStatusCounts: getStatusCounts,
    getMetrics: getMetrics,
    getFilterOptions: getFilterOptions,
    filterProjects: filterProjects,

    filterState: filterState,
    getFilterState: getFilterState,
    setFilter: setFilter,
    onFilterChange: onFilterChange,

    FRESHNESS_WINDOW_DAYS: FRESHNESS_WINDOW_DAYS,
    AT_RISK_STALE_DAYS: AT_RISK_STALE_DAYS
  };
}());
