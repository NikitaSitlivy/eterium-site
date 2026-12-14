<!-- pages/Profile.vue -->
<script setup lang="ts">
import RewardIcon from "../components/RewardIcon.vue";
import { ref, reactive, computed, onMounted, watch } from "vue";
import { useRoute } from "vue-router";
import { useAuth } from "../composables/useAuth";
import { supabase } from "../lib/superbase";
import UiSpinner from "../components/UiSpinner.vue";

/* ----------------------- route/auth ----------------------- */
const route = useRoute();
const { user } = useAuth();

const usernameParam = computed(
  () => (route.params.username as string | undefined) || undefined
);
const isPublicView = computed(() => Boolean(usernameParam.value));

/* ----------------------- state ----------------------- */
const pending = ref(false);
const err = ref<string | null>(null);
const msg = ref<string | null>(null);

/* ----------------------- profile ----------------------- */
type ProfileRow = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  created_at?: string | null;
};
const profile = reactive<ProfileRow>({
  id: "",
  username: null,
  avatar_url: null,
  bio: null,
});

const editMode = ref(false);
const formUsername = ref<string>("");
const formBio = ref<string>("");

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const usernameError = computed<string | null>(() => {
  const v = formUsername.value.trim();
  if (!v) return null;
  if (!USERNAME_RE.test(v)) return "Only letters, digits, underscore; 3-20 chars";
  return null;
});

const email = computed(() => user.value?.email ?? "");
const displayName = computed(
  () =>
    profile.username ||
    (isPublicView.value ? "User" : email.value.split("@")[0] || "User")
);
const avatarInitial = computed(() =>
  (displayName.value[0] || "U").toUpperCase()
);

const joinedAt = computed<string | null>(() => {
  const fromProfile = profile.created_at;
  if (fromProfile) return new Date(fromProfile).toLocaleDateString();
  if (!isPublicView.value) {
    const v = (user.value as any)?.created_at;
    if (v) return new Date(v).toLocaleDateString();
  }
  return null;
});

const publicLink = computed(() => {
  if (!profile.username) return "";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return origin
    ? `${origin}/u/${encodeURIComponent(profile.username)}`
    : `/u/${encodeURIComponent(profile.username)}`;
});

/* ----------------------- lists: achievements ----------------------- */
type AchRow = {
  id: string;
  title: string;
  icon_url: string | null;
  rarity: "common" | "uncommon" | "rare" | "epic" | "legendary" | string;
  earned_at: string;
};
const achLoading = ref(false);
const achRows = ref<AchRow[]>([]);
const ACH_PAGE_SIZE = 8;
const achPage = ref(0);
const achEnd = ref(false);

/* ----------------------- lists: inventory ----------------------- */
type InvRow = {
  item_id: string;
  name: string;
  rarity: "common" | "uncommon" | "rare" | "epic" | "legendary";
  icon_url: string | null;
  acquired_at: string;
};
const invLoading = ref(false);
const invRows = ref<InvRow[]>([]);
const INV_PAGE_SIZE = 8;
const invPage = ref(0);
const invEnd = ref(false);

const invItems = computed(() =>
  invRows.value.map((r) => ({
    key: `${r.item_id}-${r.acquired_at}`,
    id: r.item_id,
    name: r.name,
    rarity: r.rarity,
    icon_url: r.icon_url,
    acquired_at: r.acquired_at,
  }))
);

/* ----------------------- helpers ----------------------- */
function rarityClass(r: string) {
  if (r === "legendary") return "badge-legendary";
  if (r === "epic") return "badge-epic";
  if (r === "rare") return "badge-rare";
  if (r === "uncommon") return "badge-uncommon";
  return "badge-common";
}
function fmtDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${dd}.${m}.${y}`;
}

function resetLists() {
  achRows.value = [];
  invRows.value = [];
  achPage.value = 0;
  invPage.value = 0;
  achEnd.value = false;
  invEnd.value = false;
}

/* ----------------------- data fetching ----------------------- */
async function loadAchievementsByUser(
  userId: string,
  page = 0,
  append = false
) {
  achLoading.value = true;
  try {
    const from = page * ACH_PAGE_SIZE;
    const to = from + ACH_PAGE_SIZE - 1;

    // Публичная вьюха достижений
    const { data, error } = await supabase
      .from("achievements_public")
      .select("id, title, icon_url, rarity, earned_at, user_id")
      .eq("user_id", userId)
      .order("earned_at", { ascending: false })
      .range(from, to);

    if (error) throw error;

    const rows = (data ?? []) as AchRow[];
    achRows.value = append ? [...achRows.value, ...rows] : rows;

    achPage.value = page;
    if (rows.length < ACH_PAGE_SIZE) achEnd.value = true;
  } finally {
    achLoading.value = false;
  }
}

async function loadInventoryByUser(userId: string, page = 0, append = false) {
  if (user.value?.id !== userId) { invRows.value = []; return; }
  invLoading.value = true;
  try {
    const from = page * INV_PAGE_SIZE;
    const to = from + INV_PAGE_SIZE - 1;

    // The view enforces the owner-only inventory policy.
    const { data, error } = await supabase
      .from("inventory_public")
      .select("acquired_at, item_id, name, rarity, icon_url, user_id")
      .eq("user_id", userId)
      .order("acquired_at", { ascending: false })
      .range(from, to);

    if (error) throw error;

    const rows = (data ?? []) as InvRow[];
    invRows.value = append ? [...invRows.value, ...rows] : rows;

    invPage.value = page;
    if (rows.length < INV_PAGE_SIZE) invEnd.value = true;
  } finally {
    invLoading.value = false;
  }
}

function loadMoreAchievements() {
  if (achLoading.value || achEnd.value || !profile.id) return;
  loadAchievementsByUser(profile.id, achPage.value + 1, true);
}
function loadMoreInventory() {
  if (invLoading.value || invEnd.value || !profile.id) return;
  loadInventoryByUser(profile.id, invPage.value + 1, true);
}

/* ----------------------- copy helpers ----------------------- */
const copiedId = ref(false);
const copiedLink = ref(false);
async function copyText(text: string, flagRef: typeof copiedId) {
  try {
    await navigator.clipboard.writeText(text);
    flagRef.value = true;
    setTimeout(() => (flagRef.value = false), 1200);
  } catch {}
}
function copyId() {
  if (profile.id) copyText(profile.id, copiedId);
}
function copyPublicLink() {
  if (publicLink.value) copyText(publicLink.value, copiedLink);
}

/* ----------------------- save profile ----------------------- */
async function isUsernameTaken(uname: string, excludeId?: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .ilike("username", uname.replace(/([\\%_])/g, "\\$1"));
  if (error) throw error;
  if (!data) return false;
  return data.some((r) => r.id !== excludeId);
}

const saving = ref(false);
async function saveProfile() {
  if (isPublicView.value) return;
  if (!user.value?.id) {
    err.value = "Not signed in";
    return;
  }
  err.value = null;
  msg.value = null;

  const unameRaw = formUsername.value.trim();
  const uname = unameRaw || null;

  if (uname && usernameError.value) {
    err.value = usernameError.value;
    return;
  }
  try {
    saving.value = true;
    if (uname) {
      const taken = await isUsernameTaken(uname, user.value.id);
      if (taken) {
        err.value = "This username is already taken";
        return;
      }
    }
    const payload: Partial<ProfileRow> = {
      username: uname,
      bio: formBio.value.trim() || null,
    };
    const { error } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", user.value.id);
    if (error) throw error;
    await loadProfile(); // перезагрузим
    editMode.value = false;
    msg.value = "Profile saved";
  } catch (e: any) {
    err.value = e?.message ?? "Failed to save profile";
  } finally {
    saving.value = false;
  }
}

function cancelEdit() {
  formUsername.value = profile.username || "";
  formBio.value = profile.bio || "";
  editMode.value = false;
}

/* ----------------------- profile load ----------------------- */
async function loadProfile() {
  pending.value = true;
  err.value = null;
  try {
    if (isPublicView.value) {
      const uname = usernameParam.value!;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, avatar_url, bio, created_at")
        .ilike("username", uname.replace(/([\\%_])/g, "\\$1"))
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        err.value = "User not found";
        return;
      }
      Object.assign(profile, data);
      formUsername.value = profile.username || "";
      formBio.value = profile.bio || "";
    } else {
      if (!user.value?.id) {
        err.value = "Not signed in";
        return;
      }
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, avatar_url, bio, created_at")
        .eq("id", user.value.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        Object.assign(profile, {
          id: user.value.id,
          username: null,
          avatar_url: null,
          bio: null,
        });
      } else {
        Object.assign(profile, data);
        formUsername.value = profile.username || "";
        formBio.value = profile.bio || "";
      }
    }
  } catch (e: any) {
    err.value = e?.message ?? "Failed to load profile";
  } finally {
    pending.value = false;
  }

  // Грузим публичные секции (всегда видны)
  if (profile.id) {
    resetLists();
    await Promise.all([
      loadAchievementsByUser(profile.id, 0, false),
      loadInventoryByUser(profile.id, 0, false),
    ]);
  }
}

/* ----------------------- effects ----------------------- */
watch(usernameParam, loadProfile);
onMounted(loadProfile);
</script>

<template>
  <main id="main-content" class="eter-page eter-frame profile-page">
    <UiSpinner :overlay="true" :open="pending" label="Loading profile…" />

    <div class="profile-hero eter-hero-panel">
      <div>
        <div class="eter-eyebrow">{{ isPublicView ? 'Public profile' : 'Profile' }}</div>
        <h1 class="eter-title">{{ displayName }}</h1>
        <p class="eter-subtitle">{{ profile.bio || 'Eterium player profile.' }}</p>
      </div>

      <div class="flex items-center gap-2">
        <button
          v-if="!isPublicView"
          class="btn"
          @click="editMode = !editMode"
          :title="editMode ? 'Close editor' : 'Edit profile'"
        >
          <svg class="ico" viewBox="0 0 24 24">
            <path d="M12 20h9" />
            <path
              d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"
            />
          </svg>
          <span>{{ editMode ? "Close" : "Edit" }}</span>
        </button>

        <button
          v-if="profile.username"
          class="btn"
          @click="copyPublicLink"
          title="Copy public link"
        >
          <svg class="ico" viewBox="0 0 24 24">
            <path
              d="M8 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V8Z"
            />
            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
          </svg>
          <span>{{ copiedLink ? "Link copied" : "Copy link" }}</span>
        </button>
      </div>
    </div>

    <p v-if="err" class="err mt-3">{{ err }}</p>
    <p v-if="msg" class="ok mt-3">{{ msg }}</p>

    <section v-if="!err" class="profile-grid">
      <!-- LEFT -->
      <div class="eter-panel p-6 card-max-h">
        <div class="flex flex-col items-center">
          <img
            v-if="profile.avatar_url"
            :src="profile.avatar_url"
            alt="avatar"
            class="avatar"
              referrerpolicy="no-referrer"
          />
          <div v-else class="avatar placeholder">{{ avatarInitial }}</div>

          <div class="mt-4 text-center">
            <div class="title-lg">{{ displayName }}</div>
          </div>

          <dl class="meta mt-4">
            <div class="meta-row">
              <dt class="meta-k">ID</dt>
              <dd class="meta-v">
                <code class="mono">{{ profile.id || "—" }}</code>
                <button
                  class="copy-btn"
                  @click="copyId"
                  :disabled="!profile.id"
                  title="Copy ID"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M8 8h12v12H8z"
                      stroke="currentColor"
                      stroke-width="1.5"
                    />
                    <path
                      d="M4 4h12v12H4z"
                      stroke="currentColor"
                      stroke-width="1.5"
                    />
                  </svg>
                </button>
                <span v-if="copiedId" class="copied">copied</span>
              </dd>
            </div>

            <div class="meta-row">
              <dt class="meta-k">Joined</dt>
              <dd class="meta-v">
                <span v-if="joinedAt">{{ joinedAt }}</span>
                <span v-else class="soon">Soon</span>
              </dd>
            </div>

            <div class="meta-row" v-if="profile.username">
              <dt class="meta-k">Public</dt>
              <dd class="meta-v">
                <a
                  :href="publicLink"
                  class="link break"
                  target="_blank"
                  rel="noopener"
                >
                  {{ publicLink }}
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <!-- RIGHT -->
      <div class="eter-panel p-6">
        <h2 class="title-lg mb-4">About</h2>

        <dl class="meta" v-if="!editMode">
          <div class="meta-row">
            <dt class="meta-k">Username</dt>
            <dd class="meta-v mono">
              <template v-if="profile.username">{{ profile.username }}</template>
              <template v-else>
                <button v-if="!isPublicView" class="btn" @click="editMode = true"
                  >Set username</button
                >
                <span v-else>—</span>
              </template>
            </dd>
          </div>
          <div class="meta-row">
            <dt class="meta-k">Bio</dt>
            <dd class="meta-v">
              <template v-if="profile.bio && profile.bio.length">{{
                profile.bio
              }}</template>
              <span v-else class="soon">—</span>
            </dd>
          </div>
          <div class="meta-row">
            <dt class="meta-k">Location</dt>
            <dd class="meta-v"><span class="soon">Soon</span></dd>
          </div>
        </dl>

        <div v-else class="grid gap-3">
          <label class="field">
            <span class="field-label">Username</span>
            <input
              class="input"
              placeholder="your_name"
              v-model.trim="formUsername"
              :class="{ 'input-err': !!usernameError }"
              :disabled="saving"
            />
            <span v-if="usernameError" class="err mt-1">{{
              usernameError
            }}</span>
          </label>

          <label class="field">
            <span class="field-label">Bio</span>
            <textarea
              class="textarea"
              rows="4"
              placeholder="Tell something about you"
              v-model.trim="formBio"
              :disabled="saving"
            />
          </label>

          <div class="flex gap-2 justify-end mt-2">
            <button class="btn" @click="cancelEdit" :disabled="saving">
              Cancel
            </button>
            <button
              class="btn"
              @click="saveProfile"
              :disabled="saving || !!usernameError"
            >
              <svg class="ico" viewBox="0 0 24 24">
                <path d="M20 6L9 17l-5-5" />
              </svg>
              <span>{{ saving ? "Saving…" : "Save" }}</span>
            </button>
          </div>
        </div>

        <div class="sep my-6" />

        <!-- Highlights -->
        <h2 class="title-lg mb-3">Highlights</h2>

        <!-- Achievements (public) -->
        <div class="mini-card" style="grid-column: 1 / -1;">
          <div class="mini-title">Achievements</div>
          <div class="mini-body inv-body">
            <div v-if="achLoading && achRows.length === 0" class="inv-grid">
              <div v-for="n in 6" :key="n" class="inv-tile inv-skeleton"></div>
            </div>

            <div v-else-if="achRows.length === 0" class="text-white/60">
              No achievements yet
            </div>

            <div v-else class="inv-grid">
              <div v-for="a in achRows" :key="a.id" class="inv-tile">
                <div class="inv-imgwrap">
                  <RewardIcon :name="a.title" :url="a.icon_url" class="inv-img" />
                </div>
                <div class="inv-footer">
                  <div class="inv-name" :title="a.title">{{ a.title }}</div>
                  <span class="inv-badge" :class="rarityClass(a.rarity)">{{
                    a.rarity
                  }}</span>
                </div>
                <div class="inv-date">{{ fmtDate(a.earned_at) }}</div>
              </div>
            </div>

            <div v-if="!achLoading && achRows.length && !achEnd" class="mt-3">
              <button class="btn" @click="loadMoreAchievements">Load more</button>
            </div>
          </div>
        </div>

        <!-- Inventory (owner only) -->
        <div v-if="user?.id === profile.id" class="mini-card" style="grid-column: 1 / -1;">
          <div class="mini-title">Inventory · Private</div>

          <div v-if="invLoading && invItems.length === 0" class="mini-body inv-body">
            <div class="inv-grid">
              <div v-for="n in 8" :key="n" class="inv-tile inv-skeleton"></div>
            </div>
          </div>

          <div v-else-if="invItems.length === 0" class="mini-body text-white/60">
            No items yet
          </div>

          <div v-else class="mini-body inv-body">
            <div class="inv-grid">
              <div v-for="it in invItems" :key="it.key" class="inv-tile">
                <div class="inv-imgwrap">
                  <RewardIcon :name="it.name" :url="it.icon_url" class="inv-img" />
                </div>

                <div class="inv-footer">
                  <div class="inv-name" :title="it.name">{{ it.name }}</div>
                  <span class="inv-badge" :class="rarityClass(it.rarity)">{{
                    it.rarity
                  }}</span>
                </div>

                <div class="inv-date">{{ fmtDate(it.acquired_at) }}</div>
              </div>
            </div>

            <div v-if="!invLoading && invItems.length && !invEnd" class="mt-3">
              <button class="btn" @click="loadMoreInventory">Load more</button>
            </div>
          </div>
        </div>

        <!-- Social (placeholder) -->
        <div class="mini-card" style="grid-column: 1 / -1;">
          <div class="mini-title">Social</div>
          <div class="mini-body"><span class="soon">Soon</span></div>
        </div>
      </div>
    </section>
  </main>
</template>
