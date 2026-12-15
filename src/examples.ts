import type { CodeLanguage } from './code-language'

// These are hand-written typing excerpts, never executed or added to a profile on startup.
type Sample = { language: CodeLanguage; id: string; level: 1 | 2 | 3; text: string }
export const examples = [
  {
    language: 'cpp',
    id: 'power',
    level: 1,
    text: `long long power(long long x, int n) {
    long long result = 1;
    while (n > 0) {
        if (n & 1) result *= x;
        x *= x;
        n >>= 1;
    }
    return result;
}`,
  },
  {
    language: 'cpp',
    id: 'binary',
    level: 1,
    text: `int lowerIndex(const vector<int>& a, int x) {
    int l = 0, r = a.size();
    while (l < r) {
        int mid = l + (r - l) / 2;
        if (a[mid] < x) l = mid + 1;
        else r = mid;
    }
    return l;
}`,
  },
  {
    language: 'cpp',
    id: 'gcd',
    level: 1,
    text: `int gcd(int a, int b) {
    while (b) {
        a %= b;
        swap(a, b);
    }
    return a;
}`,
  },
  {
    language: 'cpp',
    id: 'prefix',
    level: 1,
    text: `vector<long long> prefix(n + 1);
for (int i = 0; i < n; ++i) {
    prefix[i + 1] = prefix[i] + a[i];
}`,
  },
  {
    language: 'cpp',
    id: 'dsu',
    level: 2,
    text: `int find(int x) {
    if (p[x] == x) return x;
    return p[x] = find(p[x]);
}

void unite(int x, int y) {
    x = find(x);
    y = find(y);
    if (x == y) return;
    if (size[x] < size[y]) swap(x, y);
    p[y] = x;
    size[x] += size[y];
}`,
  },
  {
    language: 'cpp',
    id: 'fenwick',
    level: 2,
    text: `struct Fenwick {
    vector<int> t;

    Fenwick(int n) : t(n + 1) {}

    void add(int i, int x) {
        for (; i < (int)t.size(); i += i & -i)
            t[i] += x;
    }

    int sum(int i) {
        int res = 0;
        for (; i > 0; i -= i & -i)
            res += t[i];
        return res;
    }
};`,
  },
  {
    language: 'cpp',
    id: 'stack',
    level: 2,
    text: `vector<int> st, next(n, -1);
for (int i = 0; i < n; ++i) {
    while (!st.empty() && a[st.back()] < a[i]) {
        next[st.back()] = i;
        st.pop_back();
    }
    st.push_back(i);
}`,
  },
  {
    language: 'cpp',
    id: 'bfs',
    level: 2,
    text: `queue<int> q;
vector<int> dist(n, -1);
q.push(s);
dist[s] = 0;
while (!q.empty()) {
    int u = q.front();
    q.pop();
    for (int v : g[u]) {
        if (dist[v] != -1) continue;
        dist[v] = dist[u] + 1;
        q.push(v);
    }
}`,
  },
  {
    language: 'cpp',
    id: 'dijkstra',
    level: 3,
    text: `using Node = pair<long long, int>;
priority_queue<Node, vector<Node>, greater<Node>> q;
vector<long long> dist(n, 1LL << 60);
dist[s] = 0;
q.emplace(0, s);
while (!q.empty()) {
    auto [d, u] = q.top();
    q.pop();
    if (d != dist[u]) continue;
    for (auto [v, w] : g[u]) {
        if (d + w >= dist[v]) continue;
        dist[v] = d + w;
        q.emplace(dist[v], v);
    }
}`,
  },
  {
    language: 'cpp',
    id: 'kmp',
    level: 3,
    text: `vector<int> pi(s.size());
for (int i = 1; i < (int)s.size(); ++i) {
    int j = pi[i - 1];
    while (j && s[i] != s[j]) {
        j = pi[j - 1];
    }
    if (s[i] == s[j]) ++j;
    pi[i] = j;
}`,
  },
  {
    language: 'cpp',
    id: 'segment',
    level: 3,
    text: `long long query(int l, int r) {
    long long ans = 0;
    for (l += n, r += n; l < r; l >>= 1, r >>= 1) {
        if (l & 1) ans += tree[l++];
        if (r & 1) ans += tree[--r];
    }
    return ans;
}`,
  },
  {
    language: 'cpp',
    id: 'topo',
    level: 3,
    text: `queue<int> q;
vector<int> order;
for (int i = 0; i < n; ++i) {
    if (!in[i]) q.push(i);
}
while (!q.empty()) {
    int u = q.front();
    q.pop();
    order.push_back(u);
    for (int v : g[u]) {
        if (--in[v] == 0) q.push(v);
    }
}`,
  },
  {
    language: 'c',
    id: 'total',
    level: 1,
    text: `int total(const int *a, int n) {
    int sum = 0;
    for (int i = 0; i < n; ++i)
        sum += a[i];
    return sum;
}`,
  },
  {
    language: 'python',
    id: 'words',
    level: 1,
    text: `def count_words(text):
    counts = {}
    for word in text.lower().split():
        counts[word] = counts.get(word, 0) + 1
    return counts`,
  },
  {
    language: 'java',
    id: 'sort',
    level: 1,
    text: `List<String> names = new ArrayList<>(users);
names.sort(Comparator.comparingInt(String::length));
for (String name : names) {
    System.out.println(name);
}`,
  },
  {
    language: 'javascript',
    id: 'filter',
    level: 1,
    text: `const labels = products
  .filter(item => item.active)
  .map(item => item.name.trim());`,
  },
  {
    language: 'typescript',
    id: 'types',
    level: 1,
    text: `type Point = { x: number; y: number };

function lengthOf(p: Point): number {
  return Math.hypot(p.x, p.y);
}`,
  },
  {
    language: 'go',
    id: 'slice',
    level: 1,
    text: `func counts(values []int) map[int]int {
\tseen := make(map[int]int)
\tfor _, v := range values {
\t\tseen[v]++
\t}
\treturn seen
}`,
  },
  {
    language: 'rust',
    id: 'pattern',
    level: 1,
    text: `fn first_even(items: &[i32]) -> Option<i32> {
    items.iter().copied().find(|x| x % 2 == 0)
}`,
  },
  {
    language: 'csharp',
    id: 'query',
    level: 1,
    text: `var names = users
    .Where(user => user.Active)
    .Select(user => user.Name)
    .OrderBy(name => name)
    .ToList();`,
  },
] as const satisfies readonly Sample[]

export type Example = (typeof examples)[number]
export type ExampleId = Example['id']
export const findExample = (id?: string) => examples.find((row) => row.id === id)
