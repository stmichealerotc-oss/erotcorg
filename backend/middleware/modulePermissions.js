const MODULES = [
    'dashboard',
    'members',
    'accounting',
    'contributions',
    'inventory',
    'reports',
    'tasks',
    'notifications',
    'websiteAnnouncements',
    'documents',
    'certificates',
    'promises',
    'settings',
    'user-management',
];

const ACTIONS = ['view', 'create', 'edit', 'delete'];

const ROLE_MODULES = {
    'super-admin': MODULES,
    admin: [
        'dashboard', 'members', 'accounting', 'contributions', 'inventory',
        'reports', 'tasks', 'notifications', 'websiteAnnouncements',
        'documents', 'certificates', 'promises', 'settings',
    ],
    chairperson: ['dashboard', 'members', 'reports', 'tasks', 'documents', 'certificates'],
    secretary: ['dashboard', 'members', 'reports', 'tasks', 'documents', 'certificates'],
    accountant: ['dashboard', 'accounting', 'contributions', 'inventory', 'reports'],
    'holder-of-goods': ['dashboard', 'inventory'],
    'community-coordinator': ['dashboard', 'members', 'tasks', 'documents', 'certificates'],
    visitor: ['dashboard', 'members', 'accounting', 'reports', 'tasks'],
    member: ['dashboard', 'members', 'tasks'],
};

const READ_ONLY_MODULES = new Set(['dashboard', 'reports']);

function getDefaultModulePermissions(role) {
    const enabledModules = ROLE_MODULES[role] || ['dashboard'];
    const permissions = {};

    MODULES.forEach(module => {
        const enabled = enabledModules.includes(module);
        permissions[module] = {
            view: enabled,
            create: enabled && !READ_ONLY_MODULES.has(module) && !['member', 'visitor'].includes(role),
            edit: enabled && !READ_ONLY_MODULES.has(module) && !['member', 'visitor'].includes(role),
            delete: enabled && !READ_ONLY_MODULES.has(module) && !['member', 'visitor'].includes(role),
        };
    });

    if (role === 'super-admin') {
        MODULES.forEach(module => {
            permissions[module] = { view: true, create: true, edit: true, delete: true };
        });
    }

    return permissions;
}

function getEffectiveModulePermissions(user) {
    const defaults = getDefaultModulePermissions(user?.role);
    if (user?.role === 'super-admin') {
        return getDefaultModulePermissions('super-admin');
    }

    const overrides = user?.modulePermissions;
    if (!overrides || typeof overrides !== 'object') return defaults;

    MODULES.forEach(module => {
        const moduleOverride = overrides[module];
        if (!moduleOverride || typeof moduleOverride !== 'object') return;
        ACTIONS.forEach(action => {
            if (typeof moduleOverride[action] === 'boolean') {
                defaults[module][action] = moduleOverride[action];
            }
        });
    });
    return defaults;
}

function normalizeModulePermissions(value, role) {
    const defaults = getDefaultModulePermissions(role);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return defaults;

    const normalized = {};
    MODULES.forEach(module => {
        normalized[module] = { ...defaults[module] };
        const requested = value[module];
        if (!requested || typeof requested !== 'object' || Array.isArray(requested)) return;
        ACTIONS.forEach(action => {
            if (typeof requested[action] === 'boolean') {
                normalized[module][action] = requested[action];
            }
        });
    });

    if (role === 'super-admin') return getDefaultModulePermissions('super-admin');
    normalized['user-management'] = { view: false, create: false, edit: false, delete: false };
    return normalized;
}

function authorizeModulePermission(module, action) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ success: false, error: 'Authentication required.' });
        }
        if (req.user.role === 'super-admin') return next();

        const permissions = getEffectiveModulePermissions(req.user);
        if (!MODULES.includes(module) || !ACTIONS.includes(action) || !permissions[module]?.[action]) {
            return res.status(403).json({
                success: false,
                error: `Access denied. ${action} permission is required for ${module}.`,
                code: 'INSUFFICIENT_MODULE_PERMISSION',
                module,
                action,
            });
        }
        next();
    };
}

function authorizeModuleByMethod(module) {
    return (req, res, next) => {
        if (
            module === 'contributions'
            && ['member', 'visitor'].includes(req.user?.role)
            && req.method === 'GET'
            && /^\/member\/[^/]+(?:\/tithe-status)?\/?$/.test(req.path || '')
        ) {
            return next();
        }

        let action;
        if (req.method === 'GET' || req.method === 'HEAD') {
            action = 'view';
        } else if (req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
            action = req.method === 'DELETE' ? 'delete' : 'edit';
        } else if (req.method === 'POST') {
            const path = req.path || '';
            action = /\/(bulk|comments|subtasks|time|verify|fulfill|approve|reject|sign|validate|auto-populate|upload|send|attachments|email|generate-update-token|donate|consume|digital-approval)(\/|$)/i.test(path)
                || /\/send-/i.test(path)
                ? 'edit'
                : /\/(parse-qr|generate-pdf)(\/|$)/i.test(path)
                    ? 'view'
                    : 'create';
        } else {
            return next();
        }
        return authorizeModulePermission(module, action)(req, res, next);
    };
}

module.exports = {
    MODULES,
    ACTIONS,
    getDefaultModulePermissions,
    getEffectiveModulePermissions,
    normalizeModulePermissions,
    authorizeModulePermission,
    authorizeModuleByMethod,
};
