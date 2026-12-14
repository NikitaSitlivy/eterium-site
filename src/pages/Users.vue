<script setup lang="ts">
import { computed, nextTick, ref } from "vue"
import { useRouter } from "vue-router"
import { supabase } from "../lib/superbase"
import { useAuth } from "../composables/useAuth"
import { usePlayerSearch } from "../composables/usePlayerSearch"

const router = useRouter()
const { user } = useAuth()
const myId = computed(() => user.value?.id ?? null)
const { q, items, relations, total, page, totalPages, status, loadPage } = usePlayerSearch(myId)
const results = ref<HTMLElement | null>(null)

// Keep the first, current and last pages reachable even with thousands of matches.
const pageLinks = computed(() => {
  const last = totalPages.value
  const numbers: number[] = []
  for (let i = Math.max(1, page.value - 1); i <= Math.min(last, page.value + 1); i++) {
    numbers.push(i)
  }
  if (numbers[0] > 1) numbers.unshift(1)
  if (numbers[numbers.length - 1] < last) numbers.push(last)
  return numbers
})

async function changePage(next: number) {
  if (next === page.value || status.value !== "ready") return
  await loadPage(next)
  await nextTick()
  if (status.value === "ready") {
    results.value?.focus({ preventScroll: true })
    results.value?.scrollIntoView({ block: "start" })
  }
}

function goChat(userId: string) {
  router.push({ path: "/messages", query: { to: userId } })
}

async function sendFriendRequest(userId: string) {
  if (!myId.value) return
  // оптимистично
  relations.value = { ...relations.value, [userId]: "pending_out" }
  const { error } = await supabase.from("friendships").insert({
    requester: myId.value,
    addressee: userId,
    status: "pending",
  })
  if (error) {
    relations.value = { ...relations.value, [userId]: "none" }
  }
}

async function acceptFriendRequest(userId: string) {
  if (!myId.value) return
  relations.value = { ...relations.value, [userId]: "friends" }
  const { error } = await supabase
    .from("friendships")
    .update({ status: "accepted" })
    .eq("requester", userId)
    .eq("addressee", myId.value)
  if (error) {
    relations.value = { ...relations.value, [userId]: "pending_in" }
  }
}

async function cancelFriendRequest(userId: string) {
  if (!myId.value) return
  relations.value = { ...relations.value, [userId]: "none" }
  const { error } = await supabase
    .from("friendships")
    .delete()
    .eq("requester", myId.value)
    .eq("addressee", userId)
  if (error) {
    relations.value = { ...relations.value, [userId]: "pending_out" }
  }
}

// UI helpers
function avatarLetter(name: string | null, id: string) {
  const base = name || id || "U"
  return (base[0] || "U").toUpperCase()
}
const copied = ref<string | null>(null)
async function copyId(id: string) {
  try {
    await navigator.clipboard.writeText(id)
    copied.value = id
    setTimeout(() => (copied.value = null), 1200)
  } catch {}
}
</script>

<template>
  <main id="main-content" class="eter-page users-page">
    <div class="eter-frame">
      <section class="eter-section eter-hero">
        <div class="head eter-hero-panel users-hero">
          <div>
            <div class="eter-eyebrow">Community</div>
            <h1 class="eter-title">Find players</h1>
          </div>
          <div class="tools" role="search">
            <div class="search">
              <svg class="ico" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input
                v-model="q"
                type="search"
                aria-label="Search by username"
                aria-describedby="player-search-status"
                placeholder="Search by username…"
                class="search-input"
                autocomplete="off"
                spellcheck="false"
              />
            </div>
            <p id="player-search-status" class="count" role="status">
              <template v-if="status === 'idle'">Enter all or part of a username.</template>
              <template v-else-if="status === 'waiting' || status === 'loading'">Searching…</template>
              <template v-else-if="status === 'ready'">
                {{ total }} result{{ total === 1 ? "" : "s" }}
                <template v-if="totalPages > 1"> · Page {{ page }} of {{ totalPages }}</template>
              </template>
            </p>
          </div>
        </div>
      </section>

      <section
        v-if="status === 'ready' || status === 'error' || items.length"
        ref="results"
        class="eter-section eter-content player-results"
        aria-label="Search results"
        :aria-busy="status === 'loading'"
        tabindex="-1"
      >
        <div v-if="status === 'error'" class="empty eter-panel" role="alert">
          <p>Couldn't load players.</p>
          <button class="btn mt-3" @click="loadPage(page)">Try again</button>
        </div>
        <div v-else-if="!items.length" class="empty eter-panel">
          <h2 class="empty-title">No players found</h2>
          <p>Check the spelling or try a shorter username.</p>
        </div>
        <div v-else class="grid gap-3 md:grid-cols-2 xl:grid-cols-3 mt-4">
          <article
            v-for="u in items"
            :key="u.id"
            class="user-card eter-panel"
          >
            <div class="row">
              <img v-if="u.avatar_url" :src="u.avatar_url" alt="" class="avatar" />
              <div v-else class="avatar placeholder">
                {{ avatarLetter(u.username, u.id) }}
              </div>

              <div class="info">
                <div class="name">
                  <RouterLink
                    :to="`/u/${encodeURIComponent(u.username)}`"
                    class="link"
                  >
                    {{ u.username }}
                  </RouterLink>
                </div>
                <div class="sub">
                  <span class="mono">{{ u.id.slice(0, 8) }}…</span>
                  <button
                    class="copy-btn"
                    @click="copyId(u.id)"
                    :title="`Copy ${u.id}`"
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
                  <span v-if="copied === u.id" class="copied">copied</span>
                </div>
              </div>

              <!-- actions справа -->
              <div class="actions">
                <!-- друзья -->
                <button
                  v-if="(relations[u.id] === 'none' || !relations[u.id]) && u.id !== myId"
                  class="btn small"
                  @click="sendFriendRequest(u.id)"
                >
                  Add
                </button>
                <button
                  v-else-if="relations[u.id] === 'pending_out'"
                  class="btn small"
                  @click="cancelFriendRequest(u.id)"
                >
                  Sent
                </button>
                <button
                  v-else-if="relations[u.id] === 'pending_in'"
                  class="btn small"
                  @click="acceptFriendRequest(u.id)"
                >
                  Accept
                </button>
                <span v-else-if="relations[u.id] === 'friends'" class="badge">
                  Friends
                </span>
              </div>
            </div>

            <div class="foot">
              <div class="created" v-if="u.created_at">
                Joined {{ new Date(u.created_at).toLocaleDateString() }}
              </div>
              <div class="created" v-else>
                Joined —
              </div>

              <div class="flex gap-2">
                <RouterLink
                  :to="`/u/${encodeURIComponent(u.username)}`"
                  class="btn"
                  title="Open profile"
                >
                  View
                </RouterLink>

                <!-- Message -->
                <button
                  v-if="u.id !== myId"
                  class="btn"
                  type="button"
                  @click="goChat(u.id)"
                >
                  Message
                </button>
              </div>
            </div>
          </article>
        </div>

        <nav v-if="totalPages > 1 && status !== 'error'" class="pager" aria-label="Search result pages">
          <button aria-label="Previous page" :disabled="page === 1 || status === 'loading'" @click="changePage(page - 1)">
            ← <span>Prev</span>
          </button>
          <div class="pages">
            <template v-for="(n, i) in pageLinks" :key="n">
              <span v-if="i > 0 && n > pageLinks[i - 1] + 1" aria-hidden="true">…</span>
              <button
                :aria-label="'Page ' + n"
                :aria-current="page === n ? 'page' : undefined"
                :disabled="status === 'loading'"
                @click="changePage(n)"
              >{{ n }}</button>
            </template>
          </div>
          <button aria-label="Next page" :disabled="page === totalPages || status === 'loading'" @click="changePage(page + 1)">
            <span>Next</span> →
          </button>
        </nav>
      </section>
    </div>
  </main>
</template>
