import {
  type OrderHistoryAction,
  type OrderStatus,
  PERMISSIONS,
  type Plant,
  type PlantScope,
  type ProcessFieldDefinition,
  type ProductType,
  type QaStatus,
  type StageColorToken,
  type StageStatusValue,
  SYSTEM_ROLE_KEYS,
} from '@sanolet/contracts';

export interface SeedRole {
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

export interface SeedStage {
  key: string;
  label: string;
  description: string;
  sequence: number;
  displayOrder: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  isSequenceLocked: boolean;
  isSystem: boolean;
  isTerminal: boolean;
  isActive: boolean;
  showInSidebar: boolean;
  sidebarPath: string;
  requiredPermission: string;
  colorToken: StageColorToken;
  targetDays: number | null;
  fields: ProcessFieldDefinition[];
}

export interface SeedUser {
  name: string;
  email: string;
  password: string;
  roleKey: string;
  plantScope: PlantScope;
  status: 'active' | 'inactive';
  mustChangePassword: boolean;
}

export interface SeedOrder {
  orderNo: string;
  party: string;
  brand: string;
  plant: Plant;
  stageKey: string;
  status: OrderStatus;
  qaStatus: QaStatus;
  orderDate: Date;
  stageStartedAt: Date;
  stageCompletionDays: number | null;
}

export const SEED_ROLES: readonly SeedRole[] = [
  {
    key: SYSTEM_ROLE_KEYS.ADMIN,
    name: 'Admin',
    description: 'Full operational, process builder, and user management access.',
    isSystem: true,
    permissions: ['*'],
  },
  {
    key: SYSTEM_ROLE_KEYS.QA,
    name: 'QA',
    description: 'Quality Assurance overview and assigned process access.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.QC,
    name: 'QC',
    description: 'Quality Control testing and assigned process access.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DESIGNER,
    name: 'Designer',
    description: 'Artwork preparation and assigned process tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PPMC,
    name: 'PPMC',
    description: 'Primary Production Planning & Material Control.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PRODUCTION,
    name: 'Production',
    description: 'Manufacturing floor execution and daily reporting.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PACKING,
    name: 'Packing',
    description: 'Secondary packing and labelling operations.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DISPATCH,
    name: 'Dispatch',
    description: 'Finished goods clearance and dispatch logistics.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PURCHASE,
    name: 'Purchase',
    description: 'Packaging material procurement and vendor tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QA,
    name: 'Daily Reporter (QA)',
    description: 'Scoped strictly to QA daily reporting.',
    isSystem: true,
    permissions: [PERMISSIONS.DAILY_REPORTS_READ, PERMISSIONS.DAILY_REPORTS_CREATE],
  },
  {
    key: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QC,
    name: 'Daily Reporter (QC)',
    description: 'Scoped strictly to QC daily reporting.',
    isSystem: true,
    permissions: [PERMISSIONS.DAILY_REPORTS_READ, PERMISSIONS.DAILY_REPORTS_CREATE],
  },
  {
    key: SYSTEM_ROLE_KEYS.DAILY_REPORTER_PRODUCTION,
    name: 'Daily Reporter (Production)',
    description: 'Scoped strictly to Production daily reporting.',
    isSystem: true,
    permissions: [PERMISSIONS.DAILY_REPORTS_READ, PERMISSIONS.DAILY_REPORTS_CREATE],
  },
];

export const SEED_STAGES: readonly SeedStage[] = [];

export const SEED_USERS: readonly SeedUser[] = [
  {
    name: 'Arvind Deshmukh',
    email: 'admin@sanolet.com',
    password: 'AdminPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.ADMIN,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Dr. Priya Nair',
    email: 'priya.nair@sanolet.com',
    password: 'QaPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.QA,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Rajesh Mehta',
    email: 'rajesh.mehta@sanolet.com',
    password: 'QcPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.QC,
    plantScope: 'General',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Neha Kulkarni',
    email: 'neha.kulkarni@sanolet.com',
    password: 'DesignPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.DESIGNER,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Vikram Shah',
    email: 'vikram.shah@sanolet.com',
    password: 'PpmcPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PPMC,
    plantScope: 'Beta',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Suresh Patel',
    email: 'suresh.patel@sanolet.com',
    password: 'ProdPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PRODUCTION,
    plantScope: 'Beta',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Meera Verma',
    email: 'meera.verma@sanolet.com',
    password: 'PurPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PURCHASE,
    plantScope: 'General',
    status: 'inactive',
    mustChangePassword: false,
  },
  {
    name: 'Anjali Rao',
    email: 'anjali.rao@sanolet.com',
    password: 'DailyPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QA,
    plantScope: 'General',
    status: 'active',
    mustChangePassword: false,
  },
];

export const SEED_ORDERS: readonly SeedOrder[] = [];

export const SEED_PACKINGS = [
  {
    idNo: 'SNL_2A_044',
    packingType: 'Alu-Alu',
    packSizeMm: '136 X 80',
    printedFoilSizeMm: '175',
    baseFoilSizeMm: '175',
    printedFoilPerKg: '9.85',
    baseFoilPerKg: '29.4',
  },
  {
    idNo: 'HC BLISS SNL 022',
    packingType: 'Alu-PVC',
    packSizeMm: '81 X 80 MM',
    printedFoilSizeMm: '120',
    baseFoilSizeMm: '124',
    printedFoilPerKg: '11.20',
    baseFoilPerKg: '22.5',
  },
  {
    idNo: 'HC TR SNL D11',
    packingType: 'Alu-Alu',
    packSizeMm: '120 X 70 MM',
    printedFoilSizeMm: '155',
    baseFoilSizeMm: '155',
    printedFoilPerKg: '10.10',
    baseFoilPerKg: '26.8',
  },
  {
    idNo: 'SNL_BL_018',
    packingType: 'Blister',
    packSizeMm: '95 X 65 MM',
    printedFoilSizeMm: '130',
    baseFoilSizeMm: '134',
    printedFoilPerKg: '12.40',
    baseFoilPerKg: '18.9',
  },
] as const;

export const SEED_TABLET_SHAPES = [
  { idNo: 'SHAPE_001', shape: 'Round Biconvex', size: '8.0 MM' },
  { idNo: 'SHAPE_002', shape: 'Oblong Caplet', size: '16.5 X 7.2 MM' },
  { idNo: 'SHAPE_003', shape: 'Oval Coated', size: '12.0 X 6.5 MM' },
  { idNo: 'SHAPE_004', shape: 'Round Flat Bevelled', size: '10.5 MM' },
] as const;

export const SEED_MANUFACTURERS = [
  {
    name: 'WELLONA (GUJ/DRUGS/G/28A/7512-A) (G/28A/7512-A)',
    licenceNo: 'GUJ/DRUGS/G/28A/7512-A',
    neutralCode: 'G/28A/7512-A',
  },
  {
    name: 'WELLONA (GUJ/DRUGS/G/25A/6144-A) (G/25A/6144-A)',
    licenceNo: 'GUJ/DRUGS/G/25A/6144-A',
    neutralCode: 'G/25A/6144-A',
  },
  {
    name: 'SANOLET (GUJ/DRUGS/G/25/2688) (G/25/2688)',
    licenceNo: 'GUJ/DRUGS/G/25/2688',
    neutralCode: 'G/25/2688',
  },
  {
    name: 'SANOLET (GUJ/DRUGS/G/28/1888) (G/28/1888)',
    licenceNo: 'GUJ/DRUGS/G/28/1888',
    neutralCode: 'G/28/1888',
  },
] as const;

export interface DemoOrderSeedBlueprint {
  orderNo: string;
  party: string;
  plant: Plant;
  productType: ProductType;
  brandLookup: string;
  qtyBox: number | null;
  qtyStrip: number | null;
  qtyNos: number;
  shelfLifeMonths: 12 | 18 | 24 | 36 | 48;
  mfgCode: string | null;
  rate: number | null;
  remarks: string | null;
  cancelReason: string | null;
  stageKey: string;
  activeStageKeys?: string[];
  processFlowKeys?: Array<{
    stageKey: string;
    isParallel?: boolean;
    parallelGroupId?: string | null;
    targetDays?: number | null;
  }>;
  status: OrderStatus;
  qaStatus: QaStatus;
  orderDate: Date;
  stageStartedAt: Date;
  stageCompletionDays: number | null;
  stageStatuses: Record<string, StageStatusValue>;
  stageData: Record<string, Record<string, unknown>>;
  history: Array<{
    action: OrderHistoryAction;
    summary: string;
    actorName: string;
    actorEmail: string;
    stageKey: string | null;
    timestamp: Date;
  }>;
  comments: Array<{
    body: string;
    authorEmail: string;
    createdAt: Date;
  }>;
}

function utcDaysAgo(days: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days));
}

/**
 * Optional editable sample processes (all `isSystem: false`) seeded by `pnpm --filter @sanolet/api seed`.
 * Clean client onboarding uses `seed:clean` (`SEED_STAGES = []`).
 */
export const DEMO_STAGES: readonly SeedStage[] = [
  {
    key: 'pis',
    label: 'PIS Review',
    description: 'Product Information Sheet verification before artwork and material procurement.',
    sequence: 1,
    displayOrder: 1,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=pis',
    requiredPermission: 'pis:read',
    colorToken: 'teal',
    targetDays: 7,
    fields: [
      {
        key: 'documents_required',
        label: 'Documents Required',
        type: 'multi_select',
        required: true,
        options: ['Formula Sheet', 'Packing Spec', 'Artwork Proof', 'COA'],
      },
      {
        key: 'batch_type',
        label: 'Order Category',
        type: 'select',
        required: true,
        options: ['New Brand', 'Repeat Order', 'Export Tender'],
      },
      {
        key: 'pis_notes',
        label: 'PIS Notes',
        type: 'textarea',
        required: false,
        placeholder: 'Regulatory or specification notes',
        options: [],
      },
    ],
  },
  {
    key: 'artwork',
    label: 'Artwork',
    description: 'Carton, foil, and label artwork preparation and client approval.',
    sequence: 2,
    displayOrder: 2,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=artwork',
    requiredPermission: 'artwork:read',
    colorToken: 'violet',
    targetDays: 7,
    fields: [
      {
        key: 'artwork_code',
        label: 'Artwork Code',
        type: 'text',
        required: true,
        placeholder: 'e.g. ART-2026-001',
        options: [],
      },
      {
        key: 'approval_date',
        label: 'Approval Date',
        type: 'date',
        required: true,
        options: [],
      },
      {
        key: 'cylinder_ready',
        label: 'Cylinder / Plate Ready?',
        type: 'boolean',
        required: true,
        options: [],
      },
    ],
  },
  {
    key: 'pm_supply',
    label: 'PM Supply',
    description: 'Packaging material procurement, PO tracking, and store receipt.',
    sequence: 3,
    displayOrder: 3,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=pm_supply',
    requiredPermission: 'pm_supply:read',
    colorToken: 'sky',
    targetDays: 15,
    fields: [
      {
        key: 'materials_received',
        label: 'Materials Received',
        type: 'multi_select',
        required: true,
        options: ['Printed Foil', 'Base Foil', 'Mono Box', 'Bottle', 'Cap', 'Label', 'Shipper'],
      },
      {
        key: 'vendor_challan_no',
        label: 'Vendor Challan / GRN No.',
        type: 'text',
        required: false,
        placeholder: 'Challan reference',
        options: [],
      },
    ],
  },
  {
    key: 'production',
    label: 'Production',
    description: 'Batch planning, manufacturing execution, and yield recording.',
    sequence: 4,
    displayOrder: 4,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=production',
    requiredPermission: 'production:read',
    colorToken: 'amber',
    targetDays: 5,
    fields: [
      {
        key: 'start_date',
        label: 'Start Date',
        type: 'date',
        required: true,
        options: [],
      },
      {
        key: 'batch_number',
        label: 'Batch Number',
        type: 'text',
        required: true,
        placeholder: 'e.g. SNL-B2601',
        options: [],
      },
      {
        key: 'batch_size',
        label: 'Batch Size (Units)',
        type: 'number',
        required: true,
        placeholder: 'Planned output units',
        options: [],
      },
      {
        key: 'production_remarks',
        label: 'Production Remarks',
        type: 'textarea',
        required: false,
        options: [],
      },
    ],
  },
  {
    key: 'qc',
    label: 'QC',
    description: 'Quality Control analytical testing and finished batch release.',
    sequence: 5,
    displayOrder: 5,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=qc',
    requiredPermission: 'qc:read',
    colorToken: 'cyan',
    targetDays: 3,
    fields: [
      {
        key: 'receive_date',
        label: 'Sample Receive Date',
        type: 'date',
        required: true,
        options: [],
      },
      {
        key: 'qc_result',
        label: 'QC Result',
        type: 'select',
        required: true,
        options: ['Pass', 'Hold', 'Fail'],
      },
      {
        key: 'qc_remarks',
        label: 'QC Remarks',
        type: 'textarea',
        required: false,
        placeholder: 'Assay / microbial test summary',
        options: [],
      },
    ],
  },
  {
    key: 'packing',
    label: 'Packing',
    description: 'Primary and secondary packing, overprinting, and control sample check.',
    sequence: 6,
    displayOrder: 6,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=packing',
    requiredPermission: 'packing:read',
    colorToken: 'indigo',
    targetDays: 2,
    fields: [
      {
        key: 'packing_date',
        label: 'Packing Completion Date',
        type: 'date',
        required: true,
        options: [],
      },
      {
        key: 'sample_withdrawn',
        label: 'Control Sample Withdrawn?',
        type: 'boolean',
        required: true,
        options: [],
      },
      {
        key: 'shipper_count',
        label: 'Total Outer Shippers',
        type: 'number',
        required: false,
        placeholder: 'Cartons packed',
        options: [],
      },
    ],
  },
  {
    key: 'dispatch',
    label: 'Dispatch',
    description: 'Invoice, LR / AWB documentation, and plant clearance.',
    sequence: 7,
    displayOrder: 7,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: false,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=dispatch',
    requiredPermission: 'dispatch:read',
    colorToken: 'orange',
    targetDays: 2,
    fields: [
      {
        key: 'dispatch_date',
        label: 'Planned Dispatch Date',
        type: 'date',
        required: true,
        options: [],
      },
      {
        key: 'dispatch_qty',
        label: 'Dispatch Quantity',
        type: 'number',
        required: true,
        placeholder: 'Units ready for dispatch',
        options: [],
      },
      {
        key: 'lr_number',
        label: 'LR / AWB Number',
        type: 'text',
        required: false,
        placeholder: 'Transporter LR or AWB no.',
        options: [],
      },
    ],
  },
  {
    key: 'dispatched',
    label: 'Dispatched',
    description: 'Final handover completing the sales order lifecycle.',
    sequence: 8,
    displayOrder: 8,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: true,
    isSystem: false,
    isTerminal: true,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=dispatched',
    requiredPermission: 'dispatched:read',
    colorToken: 'emerald',
    targetDays: null,
    fields: [
      {
        key: 'handover_date',
        label: 'Actual Handover Date',
        type: 'date',
        required: true,
        options: [],
      },
      {
        key: 'pod_status',
        label: 'POD Status',
        type: 'select',
        required: true,
        options: ['Dispatched', 'POD Received'],
      },
    ],
  },
];

export const DEMO_ROLE_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  qa: ['pis:read', 'pis:update', 'qc:read'],
  qc: ['qc:read', 'qc:update'],
  designer: ['artwork:read', 'artwork:update'],
  ppmc: ['pis:read', 'pis:update', 'pm_supply:read', 'pm_supply:update'],
  production: ['production:read', 'production:update'],
  packing: ['packing:read', 'packing:update'],
  dispatch: ['dispatch:read', 'dispatch:update', 'dispatched:read', 'dispatched:update'],
  purchase: ['pm_supply:read'],
};

export function getDemoOrderBlueprints(): DemoOrderSeedBlueprint[] {
  return [
    {
      orderNo: 'SNL-BD-2026-12-0001',
      party: 'Afrinext Overseas Pvt Ltd',
      plant: 'Beta',
      productType: 'Dry Syrup',
      brandLookup: 'Beta::Dry Syrup::AFRIMOX 250MG DRY SYRUP',
      qtyBox: null,
      qtyStrip: null,
      qtyNos: 20000,
      shelfLifeMonths: 36,
      mfgCode: 'MFG-BD-101',
      rate: 17,
      remarks: 'Export shipment — English/French bilingual carton',
      cancelReason: null,
      stageKey: 'artwork',
      status: 'ACTIVE',
      qaStatus: 'PENDING',
      orderDate: utcDaysAgo(14),
      stageStartedAt: utcDaysAgo(9),
      stageCompletionDays: 7, // Overdue by 2 days
      stageStatuses: {
        pis: 'completed',
        artwork: 'in_progress',
        pm_supply: 'upcoming',
        production: 'upcoming',
        qc: 'upcoming',
        packing: 'upcoming',
        dispatch: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {
        pis: {
          documents_required: ['Formula Sheet', 'Packing Spec', 'Artwork Proof'],
          batch_type: 'Repeat Order',
          pis_notes: 'Confirmed 100ml HDPE bottle and Mixed Fruit flavour.',
        },
        artwork: {
          artwork_code: 'ART-AFR-2026-01',
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-BD-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(14),
        },
        {
          action: 'stage_completed',
          summary: 'Completed PIS Review stage for SNL-BD-2026-12-0001',
          actorName: 'Vikram Shah',
          actorEmail: 'vikram.shah@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(9),
        },
      ],
      comments: [
        {
          body: '@Neha please prioritize revised shade card for Afrimox 250mg carton.',
          authorEmail: 'admin@sanolet.com',
          createdAt: utcDaysAgo(3),
        },
      ],
    },
    {
      orderNo: 'SNL-GT-2026-12-0001',
      party: 'Wellona Pharma',
      plant: 'General',
      productType: 'Tablet',
      brandLookup: 'General::Tablet::WELLMET-500',
      qtyBox: 3000,
      qtyStrip: 30000,
      qtyNos: 300000,
      shelfLifeMonths: 36,
      mfgCode: 'MFG-GT-204',
      rate: 12.5,
      remarks: 'Priority export batch with COA',
      cancelReason: null,
      stageKey: 'qc',
      status: 'ACTIVE',
      qaStatus: 'PENDING',
      orderDate: utcDaysAgo(12),
      stageStartedAt: utcDaysAgo(1),
      stageCompletionDays: 3, // Due in 2 days (amber warning)
      stageStatuses: {
        pis: 'completed',
        artwork: 'completed',
        pm_supply: 'completed',
        production: 'completed',
        qc: 'in_progress',
        packing: 'upcoming',
        dispatch: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {
        pis: {
          documents_required: ['Formula Sheet', 'Packing Spec', 'COA'],
          batch_type: 'Repeat Order',
        },
        artwork: {
          artwork_code: 'ART-WM-500-09',
          approval_date: '2026-12-03',
          cylinder_ready: true,
        },
        pm_supply: {
          materials_received: ['Printed Foil', 'Base Foil', 'Mono Box', 'Shipper'],
          vendor_challan_no: 'GRN-8812',
        },
        production: {
          start_date: '2026-12-08',
          batch_number: 'SNL-G2614',
          batch_size: 300000,
          production_remarks: 'Compression yield 99.2%, zero rejects.',
        },
        qc: {
          receive_date: '2026-12-16',
          qc_remarks: 'Dissolution test underway.',
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-GT-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(12),
        },
        {
          action: 'stage_completed',
          summary: 'Completed Production stage for SNL-GT-2026-12-0001',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'production',
          timestamp: utcDaysAgo(1),
        },
      ],
      comments: [
        {
          body: 'Sample logged at QC lab; assay report expected tomorrow afternoon.',
          authorEmail: 'rajesh.mehta@sanolet.com',
          createdAt: utcDaysAgo(1),
        },
      ],
    },
    {
      orderNo: 'SNL-BT-2026-12-0001',
      party: 'Meridian Healthcare',
      plant: 'Beta',
      productType: 'Tablet',
      brandLookup: 'Beta::Tablet::VYCEF 250MG',
      qtyBox: 1500,
      qtyStrip: 15000,
      qtyNos: 150000,
      shelfLifeMonths: 36,
      mfgCode: 'MFG-BT-312',
      rate: 18.2,
      remarks: 'Alu-Alu 10x10 standard export run',
      cancelReason: null,
      stageKey: 'production',
      status: 'ACTIVE',
      qaStatus: 'APPROVED',
      orderDate: utcDaysAgo(10),
      stageStartedAt: utcDaysAgo(2),
      stageCompletionDays: 5, // Due in 3 days (on track)
      stageStatuses: {
        pis: 'completed',
        artwork: 'completed',
        pm_supply: 'completed',
        production: 'in_progress',
        qc: 'upcoming',
        packing: 'upcoming',
        dispatch: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {
        pis: {
          documents_required: ['Formula Sheet', 'Packing Spec'],
          batch_type: 'Export Tender',
        },
        artwork: {
          artwork_code: 'ART-VYC-250-04',
          approval_date: '2026-12-06',
          cylinder_ready: true,
        },
        pm_supply: {
          materials_received: ['Printed Foil', 'Base Foil', 'Mono Box'],
          vendor_challan_no: 'GRN-8790',
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-BT-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(10),
        },
      ],
      comments: [],
    },
    {
      orderNo: 'SNL-GC-2026-12-0001',
      party: 'Weefsel Pharma',
      plant: 'General',
      productType: 'Capsule',
      brandLookup: 'General::Capsule::PANOMILL-D',
      qtyBox: 2000,
      qtyStrip: 20000,
      qtyNos: 200000,
      shelfLifeMonths: 24,
      mfgCode: 'MFG-GC-118',
      rate: 14.5,
      remarks: 'Domestic retail distribution batch',
      cancelReason: null,
      stageKey: 'pm_supply',
      status: 'ACTIVE',
      qaStatus: 'PENDING',
      orderDate: utcDaysAgo(19),
      stageStartedAt: utcDaysAgo(16),
      stageCompletionDays: 15, // Overdue by 1 day
      stageStatuses: {
        pis: 'completed',
        artwork: 'completed',
        pm_supply: 'in_progress',
        production: 'upcoming',
        qc: 'upcoming',
        packing: 'upcoming',
        dispatch: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {
        pis: {
          documents_required: ['Formula Sheet', 'Packing Spec'],
          batch_type: 'Repeat Order',
        },
        artwork: {
          artwork_code: 'ART-PANO-19',
          approval_date: '2026-12-01',
          cylinder_ready: true,
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-GC-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(19),
        },
      ],
      comments: [
        {
          body: 'Printed Alu-Alu foil roll delayed at vendor; arrival confirmed for today.',
          authorEmail: 'admin@sanolet.com',
          createdAt: utcDaysAgo(1),
        },
      ],
    },
    {
      orderNo: 'SNL-GL-2026-12-0001',
      party: 'Wellona Pharma',
      plant: 'General',
      productType: 'Liquid',
      brandLookup: 'General::Liquid::WELLODIN SOLUTION 10%',
      qtyBox: null,
      qtyStrip: null,
      qtyNos: 12000,
      shelfLifeMonths: 36,
      mfgCode: null,
      rate: 24,
      remarks: '200ml amber PET bottles with 15ml measuring caps',
      cancelReason: null,
      stageKey: 'pis',
      activeStageKeys: ['pis', 'artwork'],
      processFlowKeys: [
        { stageKey: 'pis', isParallel: true, parallelGroupId: 'grp-gl-1', targetDays: 7 },
        { stageKey: 'artwork', isParallel: true, parallelGroupId: 'grp-gl-1', targetDays: 7 },
        { stageKey: 'pm_supply', isParallel: false, parallelGroupId: null, targetDays: 15 },
        { stageKey: 'production', isParallel: false, parallelGroupId: null, targetDays: 5 },
        { stageKey: 'qc', isParallel: false, parallelGroupId: null, targetDays: 3 },
        { stageKey: 'packing', isParallel: false, parallelGroupId: null, targetDays: 2 },
        { stageKey: 'dispatched', isParallel: false, parallelGroupId: null, targetDays: null },
      ],
      status: 'ACTIVE',
      qaStatus: 'NOT_APPLICABLE',
      orderDate: utcDaysAgo(7),
      stageStartedAt: utcDaysAgo(7),
      stageCompletionDays: 7, // Due today (amber warning)
      stageStatuses: {
        pis: 'in_progress',
        artwork: 'in_progress',
        pm_supply: 'upcoming',
        production: 'upcoming',
        qc: 'upcoming',
        packing: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {},
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-GL-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(7),
        },
      ],
      comments: [],
    },
    {
      orderNo: 'SNL-BC-2026-12-0001',
      party: 'NovaCare Exports',
      plant: 'Beta',
      productType: 'Capsule',
      brandLookup: 'Beta::Capsule::AFRIMOX 500MG CAPSULES',
      qtyBox: 2500,
      qtyStrip: 25000,
      qtyNos: 250000,
      shelfLifeMonths: 36,
      mfgCode: 'MFG-BC-502',
      rate: 16,
      remarks: '10x10 Red/White Blister capsules',
      cancelReason: null,
      stageKey: 'packing',
      status: 'ACTIVE',
      qaStatus: 'APPROVED',
      orderDate: utcDaysAgo(16),
      stageStartedAt: utcDaysAgo(1),
      stageCompletionDays: 2, // Due in 1 day (amber warning)
      stageStatuses: {
        pis: 'completed',
        artwork: 'completed',
        pm_supply: 'completed',
        production: 'completed',
        qc: 'completed',
        packing: 'in_progress',
        dispatch: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {
        pis: {
          documents_required: ['Formula Sheet', 'Packing Spec', 'Artwork Proof'],
          batch_type: 'Repeat Order',
        },
        artwork: {
          artwork_code: 'ART-AMX-500-22',
          approval_date: '2026-12-04',
          cylinder_ready: true,
        },
        pm_supply: {
          materials_received: ['Printed Foil', 'Base Foil', 'Mono Box', 'Shipper'],
          vendor_challan_no: 'GRN-8801',
        },
        production: {
          start_date: '2026-12-09',
          batch_number: 'SNL-C2608',
          batch_size: 250000,
        },
        qc: {
          receive_date: '2026-12-14',
          qc_result: 'Pass',
          qc_remarks: 'Moisture and weight variation within USP limits.',
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-BC-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(16),
        },
      ],
      comments: [],
    },
    {
      orderNo: 'SNL-GE-2026-12-0001',
      party: 'Apex Lifesciences',
      plant: 'General',
      productType: 'External',
      brandLookup: 'General::External::Diclofenac Diethylamine Gel 1.16% w/w',
      qtyBox: null,
      qtyStrip: null,
      qtyNos: 50000,
      shelfLifeMonths: 24,
      mfgCode: 'MFG-GE-089',
      rate: 21.5,
      remarks: '30g printed lamitube with domestic MRP',
      cancelReason: null,
      stageKey: 'dispatch',
      processFlowKeys: [
        { stageKey: 'pis', isParallel: false, parallelGroupId: null, targetDays: 7 },
        { stageKey: 'pm_supply', isParallel: false, parallelGroupId: null, targetDays: 15 },
        { stageKey: 'production', isParallel: false, parallelGroupId: null, targetDays: 5 },
        { stageKey: 'packing', isParallel: false, parallelGroupId: null, targetDays: 2 },
        { stageKey: 'dispatch', isParallel: false, parallelGroupId: null, targetDays: 2 },
        { stageKey: 'dispatched', isParallel: false, parallelGroupId: null, targetDays: null },
      ],
      status: 'ACTIVE',
      qaStatus: 'APPROVED',
      orderDate: utcDaysAgo(21),
      stageStartedAt: utcDaysAgo(5),
      stageCompletionDays: 2, // Overdue by 3 days
      stageStatuses: {
        pis: 'completed',
        pm_supply: 'completed',
        production: 'completed',
        packing: 'completed',
        dispatch: 'in_progress',
        dispatched: 'upcoming',
      },
      stageData: {
        packing: {
          packing_date: '2026-12-12',
          sample_withdrawn: true,
          shipper_count: 420,
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-GE-2026-12-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(21),
        },
      ],
      comments: [
        {
          body: 'Palletization complete; waiting on e-way bill and transporter vehicle placement.',
          authorEmail: 'admin@sanolet.com',
          createdAt: utcDaysAgo(2),
        },
      ],
    },
    {
      orderNo: 'SNL-BT-2026-11-0001',
      party: 'Solace Pharma',
      plant: 'Beta',
      productType: 'Tablet',
      brandLookup: 'Beta::Tablet::VYCEF 250MG',
      qtyBox: 1000,
      qtyStrip: 10000,
      qtyNos: 100000,
      shelfLifeMonths: 36,
      mfgCode: 'MFG-BT-298',
      rate: 18,
      remarks: 'Completed export dispatch batch',
      cancelReason: null,
      stageKey: 'dispatched',
      status: 'DISPATCHED',
      qaStatus: 'APPROVED',
      orderDate: utcDaysAgo(28),
      stageStartedAt: utcDaysAgo(6),
      stageCompletionDays: null,
      stageStatuses: {
        pis: 'completed',
        artwork: 'completed',
        pm_supply: 'completed',
        production: 'completed',
        qc: 'completed',
        packing: 'completed',
        dispatch: 'completed',
        dispatched: 'completed',
      },
      stageData: {
        dispatch: {
          dispatch_date: '2026-12-10',
          dispatch_qty: 100000,
          lr_number: 'LR-MUM-7721',
        },
        dispatched: {
          handover_date: '2026-12-11',
          pod_status: 'POD Received',
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-BT-2026-11-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(28),
        },
        {
          action: 'stage_completed',
          summary: 'Completed Dispatched stage for SNL-BT-2026-11-0001',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'dispatched',
          timestamp: utcDaysAgo(6),
        },
      ],
      comments: [],
    },
    {
      orderNo: 'SNL-GT-2026-11-0001',
      party: 'Wellona Pharma',
      plant: 'General',
      productType: 'Tablet',
      brandLookup: 'General::Tablet::WELLMET-500',
      qtyBox: 4000,
      qtyStrip: 40000,
      qtyNos: 400000,
      shelfLifeMonths: 36,
      mfgCode: 'MFG-GT-180',
      rate: 12,
      remarks: 'Full container load dispatched to Nhava Sheva',
      cancelReason: null,
      stageKey: 'dispatched',
      status: 'DISPATCHED',
      qaStatus: 'APPROVED',
      orderDate: utcDaysAgo(32),
      stageStartedAt: utcDaysAgo(8),
      stageCompletionDays: null,
      stageStatuses: {
        pis: 'completed',
        artwork: 'completed',
        pm_supply: 'completed',
        production: 'completed',
        qc: 'completed',
        packing: 'completed',
        dispatch: 'completed',
        dispatched: 'completed',
      },
      stageData: {
        dispatched: {
          handover_date: '2026-12-09',
          pod_status: 'Dispatched',
        },
      },
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-GT-2026-11-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(32),
        },
      ],
      comments: [],
    },
    {
      orderNo: 'SNL-BC-2026-11-0001',
      party: 'Vance Medtech',
      plant: 'Beta',
      productType: 'Capsule',
      brandLookup: 'Beta::Capsule::AFRIMOX 500MG CAPSULES',
      qtyBox: 500,
      qtyStrip: 5000,
      qtyNos: 50000,
      shelfLifeMonths: 36,
      mfgCode: null,
      rate: 16.5,
      remarks: null,
      cancelReason: 'Export import permit deferred by client.',
      stageKey: 'cancelled',
      status: 'CANCELLED',
      qaStatus: 'NOT_APPLICABLE',
      orderDate: utcDaysAgo(35),
      stageStartedAt: utcDaysAgo(25),
      stageCompletionDays: null,
      stageStatuses: {
        pis: 'completed',
        artwork: 'upcoming',
        pm_supply: 'upcoming',
        production: 'upcoming',
        qc: 'upcoming',
        packing: 'upcoming',
        dispatch: 'upcoming',
        dispatched: 'upcoming',
      },
      stageData: {},
      history: [
        {
          action: 'order_created',
          summary: 'Created sales order SNL-BC-2026-11-0001 at PIS Review',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'pis',
          timestamp: utcDaysAgo(35),
        },
        {
          action: 'order_cancelled',
          summary: 'Cancelled order SNL-BC-2026-11-0001: Export import permit deferred by client.',
          actorName: 'Arvind Deshmukh',
          actorEmail: 'admin@sanolet.com',
          stageKey: 'cancelled',
          timestamp: utcDaysAgo(25),
        },
      ],
      comments: [],
    },
  ];
}
