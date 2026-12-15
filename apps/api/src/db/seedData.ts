import {
  type OrderStatus,
  PERMISSIONS,
  type Plant,
  type PlantScope,
  type QaStatus,
  type StageColorToken,
  SYSTEM_ROLE_KEYS,
} from '@rednex/contracts';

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

function utcDaysAgo(days: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days));
}

export const SEED_ROLES: readonly SeedRole[] = [
  {
    key: SYSTEM_ROLE_KEYS.ADMIN,
    name: 'Admin',
    description: 'Full operational, workflow, user, and audit access.',
    isSystem: true,
    permissions: ['*'],
  },
  {
    key: SYSTEM_ROLE_KEYS.QA,
    name: 'QA',
    description: 'Quality Assurance overview and BMR/BPR tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.QA_READ,
      PERMISSIONS.QA_UPDATE,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.QC,
    name: 'QC',
    description: 'Quality Control testing and batch release visibility.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.QC_READ,
      PERMISSIONS.QC_UPDATE,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DESIGNER,
    name: 'Designer',
    description: 'Artwork preparation and approval tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.ARTWORK_READ,
      PERMISSIONS.ARTWORK_UPDATE,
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
      PERMISSIONS.PIS_READ,
      PERMISSIONS.PM_SUPPLY_READ,
      PERMISSIONS.PM_SUPPLY_UPDATE,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PRODUCTION,
    name: 'Production',
    description: 'Manufacturing floor execution and batch tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCTION_READ,
      PERMISSIONS.PRODUCTION_UPDATE,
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
      PERMISSIONS.PACKING_READ,
      PERMISSIONS.PACKING_UPDATE,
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
      PERMISSIONS.DISPATCH_READ,
      PERMISSIONS.DISPATCH_UPDATE,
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
      PERMISSIONS.PM_SUPPLY_READ,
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

export const SEED_STAGES: readonly SeedStage[] = [
  {
    key: 'pis',
    label: 'PIS',
    sequence: 1,
    displayOrder: 1,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=pis',
    requiredPermission: PERMISSIONS.PIS_READ,
    colorToken: 'teal',
    targetDays: 7,
  },
  {
    key: 'artwork',
    label: 'Artwork',
    sequence: 2,
    displayOrder: 2,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=artwork',
    requiredPermission: PERMISSIONS.ARTWORK_READ,
    colorToken: 'violet',
    targetDays: 7,
  },
  {
    key: 'pm_supply',
    label: 'PM Supply',
    sequence: 3,
    displayOrder: 3,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=pm_supply',
    requiredPermission: PERMISSIONS.PM_SUPPLY_READ,
    colorToken: 'sky',
    targetDays: 15,
  },
  {
    key: 'production',
    label: 'Production',
    sequence: 4,
    displayOrder: 4,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=production',
    requiredPermission: PERMISSIONS.PRODUCTION_READ,
    colorToken: 'amber',
    targetDays: 5,
  },
  {
    key: 'qc',
    label: 'QC',
    sequence: 5,
    displayOrder: 5,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=qc',
    requiredPermission: PERMISSIONS.QC_READ,
    colorToken: 'cyan',
    targetDays: 3,
  },
  {
    key: 'packing',
    label: 'Packing',
    sequence: 6,
    displayOrder: 6,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=packing',
    requiredPermission: PERMISSIONS.PACKING_READ,
    colorToken: 'indigo',
    targetDays: 2,
  },
  {
    key: 'dispatch',
    label: 'Dispatch',
    sequence: 7,
    displayOrder: 7,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: false,
    isSystem: true,
    isTerminal: false,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=dispatch',
    requiredPermission: PERMISSIONS.DISPATCH_READ,
    colorToken: 'orange',
    targetDays: 2,
  },
  {
    key: 'dispatched',
    label: 'Dispatched',
    sequence: 8,
    displayOrder: 8,
    isParallel: false,
    parallelGroupId: null,
    isSequenceLocked: true,
    isSystem: true,
    isTerminal: true,
    isActive: true,
    showInSidebar: true,
    sidebarPath: '/orders?stage=dispatched',
    requiredPermission: PERMISSIONS.DISPATCH_READ,
    colorToken: 'emerald',
    targetDays: null,
  },
];

export const SEED_USERS: readonly SeedUser[] = [
  {
    name: 'Arvind Deshmukh',
    email: 'admin@rednexpharma.com',
    password: 'AdminPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.ADMIN,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Dr. Priya Nair',
    email: 'priya.nair@rednexpharma.com',
    password: 'QaPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.QA,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Rajesh Mehta',
    email: 'rajesh.mehta@rednexpharma.com',
    password: 'QcPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.QC,
    plantScope: 'General',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Neha Kulkarni',
    email: 'neha.kulkarni@rednexpharma.com',
    password: 'DesignPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.DESIGNER,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Vikram Shah',
    email: 'vikram.shah@rednexpharma.com',
    password: 'PpmcPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PPMC,
    plantScope: 'Beta',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Meera Verma',
    email: 'meera.verma@rednexpharma.com',
    password: 'PurPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PURCHASE,
    plantScope: 'General',
    status: 'inactive',
    mustChangePassword: false,
  },
  {
    name: 'Anjali Rao',
    email: 'anjali.rao@rednexpharma.com',
    password: 'DailyPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QA,
    plantScope: 'General',
    status: 'active',
    mustChangePassword: false,
  },
];

export const SEED_ORDERS: readonly SeedOrder[] = [
  {
    orderNo: 'RDX-BD-2026-12-0001',
    party: 'Afrinext Overseas Pvt Ltd',
    brand: 'Afrimox 250mg Dry Syrup (Amoxicillin)',
    plant: 'Beta',
    stageKey: 'artwork',
    status: 'ACTIVE',
    qaStatus: 'PENDING',
    orderDate: new Date('2026-12-01T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(9),
    stageCompletionDays: 7,
  },
  {
    orderNo: 'RDX-GT-2026-11-0014',
    party: 'Wellona Pharma',
    brand: 'Wellmet-500 (Metformin 500mg BP)',
    plant: 'General',
    stageKey: 'qc',
    status: 'ACTIVE',
    qaStatus: 'PENDING',
    orderDate: new Date('2026-11-28T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(1),
    stageCompletionDays: 3,
  },
  {
    orderNo: 'RDX-BT-2026-11-0012',
    party: 'Meridian Healthcare',
    brand: 'Flixin-400 (Cefixime Tablets USP 400mg)',
    plant: 'Beta',
    stageKey: 'production',
    status: 'ACTIVE',
    qaStatus: 'APPROVED',
    orderDate: new Date('2026-11-25T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(2),
    stageCompletionDays: 5,
  },
  {
    orderNo: 'RDX-GC-2026-11-0010',
    party: 'Weefsel Pharma',
    brand: 'Panomill D (Pantoprazole 40mg + Domperidone 30mg)',
    plant: 'General',
    stageKey: 'pm_supply',
    status: 'ACTIVE',
    qaStatus: 'PENDING',
    orderDate: new Date('2026-11-22T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(16),
    stageCompletionDays: 15,
  },
  {
    orderNo: 'RDX-GE-2026-11-0009',
    party: 'Wellona Pharma',
    brand: 'Wellodin Solution 10% w/v BP',
    plant: 'General',
    stageKey: 'pis',
    status: 'ACTIVE',
    qaStatus: 'NOT_APPLICABLE',
    orderDate: new Date('2026-11-20T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(7),
    stageCompletionDays: 7,
  },
  {
    orderNo: 'RDX-BT-2026-11-0008',
    party: 'NovaCare Exports',
    brand: 'Cefixim-200 Dispersible Tablets',
    plant: 'Beta',
    stageKey: 'packing',
    status: 'ACTIVE',
    qaStatus: 'APPROVED',
    orderDate: new Date('2026-11-18T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(3),
    stageCompletionDays: 2,
  },
  {
    orderNo: 'RDX-GT-2026-11-0005',
    party: 'Apex Lifesciences',
    brand: 'Wellpar-650 (Paracetamol 650mg)',
    plant: 'General',
    stageKey: 'dispatch',
    status: 'ACTIVE',
    qaStatus: 'APPROVED',
    orderDate: new Date('2026-11-14T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(5),
    stageCompletionDays: 2,
  },
  {
    orderNo: 'RDX-BT-2026-11-0003',
    party: 'Afrinext Overseas Pvt Ltd',
    brand: 'Amoxclav 625 Tablets',
    plant: 'Beta',
    stageKey: 'dispatched',
    status: 'DISPATCHED',
    qaStatus: 'APPROVED',
    orderDate: new Date('2026-11-10T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(10),
    stageCompletionDays: null,
  },
  {
    orderNo: 'RDX-GT-2026-11-0001',
    party: 'Solace Pharma',
    brand: 'Ketowell Cream 2% w/w BP',
    plant: 'General',
    stageKey: 'dispatched',
    status: 'DISPATCHED',
    qaStatus: 'APPROVED',
    orderDate: new Date('2026-11-06T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(15),
    stageCompletionDays: null,
  },
  {
    orderNo: 'RDX-BT-2026-10-0019',
    party: 'Vance Medtech',
    brand: 'Azithro-500 Tablets',
    plant: 'Beta',
    stageKey: 'cancelled',
    status: 'CANCELLED',
    qaStatus: 'NOT_APPLICABLE',
    orderDate: new Date('2026-10-29T00:00:00.000Z'),
    stageStartedAt: utcDaysAgo(20),
    stageCompletionDays: null,
  },
];

export const SEED_PACKINGS = [
  {
    idNo: 'RENX_2A_044',
    packingType: 'Alu-Alu',
    packSizeMm: '136 X 80',
    printedFoilSizeMm: '175',
    baseFoilSizeMm: '175',
    printedFoilPerKg: '9.85',
    baseFoilPerKg: '29.4',
  },
  {
    idNo: 'HC BLISS REDN 022',
    packingType: 'Alu-PVC',
    packSizeMm: '81 X 80 MM',
    printedFoilSizeMm: '120',
    baseFoilSizeMm: '124',
    printedFoilPerKg: '11.20',
    baseFoilPerKg: '22.5',
  },
  {
    idNo: 'HC TR REDN D11',
    packingType: 'Alu-Alu',
    packSizeMm: '120 X 70 MM',
    printedFoilSizeMm: '155',
    baseFoilSizeMm: '155',
    printedFoilPerKg: '10.10',
    baseFoilPerKg: '26.8',
  },
  {
    idNo: 'RENX_BL_018',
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
    name: 'REDNEX (GUJ/DRUGS/G/25/2688) (G/25/2688)',
    licenceNo: 'GUJ/DRUGS/G/25/2688',
    neutralCode: 'G/25/2688',
  },
  {
    name: 'REDNEX (GUJ/DRUGS/G/28/1888) (G/28/1888)',
    licenceNo: 'GUJ/DRUGS/G/28/1888',
    neutralCode: 'G/28/1888',
  },
] as const;
