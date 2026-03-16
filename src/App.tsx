import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type SortOption = 'best-match' | 'stars' | 'updated'

interface GitHubRepo {
  id: number
  name: string
  full_name: string
  html_url: string
  description: string | null
  stargazers_count: number
  language: string | null
  forks_count: number
  open_issues_count: number
  owner: {
    login: string
    avatar_url: string
    html_url: string
  }
}

interface WikiRepo extends GitHubRepo {
  category: string
  tags: string[]
  savedAt: string
}

const STORAGE_KEY = 'github-repository-wiki/favorites/v1'
const RESULTS_PER_PAGE = 18

const formatNumber = (value: number) =>
  new Intl.NumberFormat('pt-BR').format(value)

const normalizeTags = (tags: string) =>
  Array.from(
    new Set(
      tags
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  )

const buildSearchQuery = (
  term: string,
  language: string,
  minimumStars: number,
) => {
  const parts = [term.trim()]

  if (language.trim()) {
    parts.push(`language:${language.trim()}`)
  }

  if (minimumStars > 0) {
    parts.push(`stars:>=${minimumStars}`)
  }

  return parts.join(' ')
}

function App() {
  const [activeView, setActiveView] = useState<'explorar' | 'wiki'>('explorar')
  const [query, setQuery] = useState('react')
  const [language, setLanguage] = useState('')
  const [minimumStars, setMinimumStars] = useState('100')
  const [sortBy, setSortBy] = useState<SortOption>('stars')
  const [repositories, setRepositories] = useState<GitHubRepo[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [favorites, setFavorites] = useState<WikiRepo[]>([])
  const [wikiSearch, setWikiSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)

      if (!raw) {
        return
      }

      const parsed = JSON.parse(raw) as WikiRepo[]
      setFavorites(Array.isArray(parsed) ? parsed : [])
    } catch {
      setFavorites([])
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites))
  }, [favorites])

  const favoriteIds = useMemo(
    () => new Set(favorites.map((repo) => repo.id)),
    [favorites],
  )

  const favoriteCategories = useMemo(
    () =>
      Array.from(
        new Set(
          favorites
            .map((repo) => repo.category.trim())
            .filter((category) => category.length > 0),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    [favorites],
  )

  const filteredFavorites = useMemo(() => {
    const categoryText = categoryFilter.trim().toLowerCase()
    const tagText = tagFilter.trim().toLowerCase()
    const wikiText = wikiSearch.trim().toLowerCase()

    return favorites.filter((repo) => {
      const matchesCategory =
        !categoryText || repo.category.toLowerCase().includes(categoryText)
      const matchesTag =
        !tagText ||
        repo.tags.some((tag) => tag.toLowerCase().includes(tagText))
      const matchesSearch =
        !wikiText ||
        repo.full_name.toLowerCase().includes(wikiText) ||
        (repo.description ?? '').toLowerCase().includes(wikiText)

      return matchesCategory && matchesTag && matchesSearch
    })
  }, [favorites, categoryFilter, tagFilter, wikiSearch])

  const fetchRepositories = async (event: FormEvent) => {
    event.preventDefault()

    const cleanQuery = query.trim()
    if (!cleanQuery) {
      setError('Digite um nome de repositório para pesquisar.')
      setRepositories([])
      return
    }

    const minimumStarsValue = Number.parseInt(minimumStars, 10)
    const stars = Number.isNaN(minimumStarsValue) ? 0 : minimumStarsValue

    const params = new URLSearchParams({
      q: buildSearchQuery(cleanQuery, language, stars),
      order: 'desc',
      per_page: String(RESULTS_PER_PAGE),
    })

    if (sortBy !== 'best-match') {
      params.set('sort', sortBy)
    }

    try {
      setIsLoading(true)
      setError('')

      const response = await fetch(
        `https://api.github.com/search/repositories?${params.toString()}`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
          },
        },
      )

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { message?: string }
          | null

        throw new Error(
          payload?.message ??
            'A busca falhou. Tente novamente em alguns instantes.',
        )
      }

      const data = (await response.json()) as { items?: GitHubRepo[] }
      setRepositories(data.items ?? [])
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Não foi possível buscar dados.'
      setError(message)
      setRepositories([])
    } finally {
      setIsLoading(false)
    }
  }

  const addFavorite = (repo: GitHubRepo) => {
    if (favoriteIds.has(repo.id)) {
      return
    }

    setFavorites((previous) => [
      {
        ...repo,
        category: 'Geral',
        tags: [],
        savedAt: new Date().toISOString(),
      },
      ...previous,
    ])
  }

  const removeFavorite = (repositoryId: number) => {
    setFavorites((previous) =>
      previous.filter((repo) => repo.id !== repositoryId),
    )
  }

  const updateCategory = (repositoryId: number, nextCategory: string) => {
    setFavorites((previous) =>
      previous.map((repo) =>
        repo.id === repositoryId ? { ...repo, category: nextCategory } : repo,
      ),
    )
  }

  const updateTags = (repositoryId: number, tagsText: string) => {
    setFavorites((previous) =>
      previous.map((repo) =>
        repo.id === repositoryId
          ? { ...repo, tags: normalizeTags(tagsText) }
          : repo,
      ),
    )
  }

  const handleQuickSearch = () => {
    setLanguage('')
    setMinimumStars('500')
    setSortBy('stars')
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">GitHub Repository Wiki</p>
          <h1>Descubra, salve e organize repositórios em uma wiki pessoal.</h1>
          <p className="hero-copy">
            Explore projetos por nome, linguagem e popularidade. Depois, monte
            sua base de referências com categorias e tags personalizadas.
          </p>
        </div>

        <div className="hero-stats">
          <article>
            <span>{repositories.length}</span>
            <p>Resultados atuais</p>
          </article>
          <article>
            <span>{favorites.length}</span>
            <p>Na sua wiki</p>
          </article>
          <article>
            <span>{favoriteCategories.length}</span>
            <p>Categorias ativas</p>
          </article>
        </div>
      </header>

      <section className="panel search-panel">
        <div className="panel-head">
          <h2>Explorar GitHub</h2>
          <button type="button" onClick={handleQuickSearch}>
            Top 500+ estrelas
          </button>
        </div>

        <form className="search-form" onSubmit={fetchRepositories}>
          <label>
            Nome do repositório
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ex: vite, react, awesome"
            />
          </label>

          <label>
            Linguagem
            <input
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              placeholder="Ex: TypeScript"
            />
          </label>

          <label>
            Popularidade mínima (estrelas)
            <input
              type="number"
              min="0"
              value={minimumStars}
              onChange={(event) => setMinimumStars(event.target.value)}
            />
          </label>

          <label>
            Ordenar por
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
            >
              <option value="best-match">Melhor correspondência</option>
              <option value="stars">Mais estrelas</option>
              <option value="updated">Atualização recente</option>
            </select>
          </label>

          <button type="submit" disabled={isLoading}>
            {isLoading ? 'Buscando...' : 'Buscar repositórios'}
          </button>
        </form>

        {error && <p className="feedback error">{error}</p>}
      </section>

      <section className="panel view-switcher">
        <button
          className={activeView === 'explorar' ? 'active' : ''}
          onClick={() => setActiveView('explorar')}
          type="button"
        >
          Resultados
        </button>
        <button
          className={activeView === 'wiki' ? 'active' : ''}
          onClick={() => setActiveView('wiki')}
          type="button"
        >
          Minha wiki
        </button>
      </section>

      {activeView === 'explorar' ? (
        <section className="panel results-panel">
          <div className="panel-head">
            <h2>Resultados da busca</h2>
            <p>{repositories.length} repositórios encontrados</p>
          </div>

          {repositories.length === 0 && !isLoading ? (
            <p className="feedback">Faça uma busca para começar.</p>
          ) : (
            <div className="card-grid">
              {repositories.map((repo) => (
                <article className="repo-card" key={repo.id}>
                  <div className="repo-main">
                    <img
                      src={repo.owner.avatar_url}
                      alt={repo.owner.login}
                      loading="lazy"
                    />

                    <div>
                      <h3>{repo.full_name}</h3>
                      <p>{repo.description ?? 'Sem descrição informada.'}</p>
                    </div>
                  </div>

                  <ul className="stats">
                    <li>⭐ {formatNumber(repo.stargazers_count)}</li>
                    <li>🍴 {formatNumber(repo.forks_count)}</li>
                    <li>🐞 {formatNumber(repo.open_issues_count)}</li>
                    <li>💻 {repo.language ?? 'N/A'}</li>
                  </ul>

                  <div className="actions">
                    <a href={repo.html_url} target="_blank" rel="noreferrer">
                      Abrir repositório
                    </a>
                    <a
                      href={repo.owner.html_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Perfil do autor
                    </a>
                    <button
                      type="button"
                      onClick={() => addFavorite(repo)}
                      disabled={favoriteIds.has(repo.id)}
                    >
                      {favoriteIds.has(repo.id)
                        ? 'Já está na wiki'
                        : 'Salvar na wiki'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="panel results-panel">
          <div className="panel-head">
            <h2>Minha wiki de repositórios</h2>
            <p>{filteredFavorites.length} itens filtrados</p>
          </div>

          <div className="wiki-filters">
            <label>
              Busca livre
              <input
                value={wikiSearch}
                onChange={(event) => setWikiSearch(event.target.value)}
                placeholder="Nome ou descrição"
              />
            </label>

            <label>
              Categoria
              <input
                list="category-suggestions"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                placeholder="Ex: Frontend"
              />
              <datalist id="category-suggestions">
                {favoriteCategories.map((category) => (
                  <option value={category} key={category} />
                ))}
              </datalist>
            </label>

            <label>
              Tag
              <input
                value={tagFilter}
                onChange={(event) => setTagFilter(event.target.value)}
                placeholder="Ex: estudo"
              />
            </label>
          </div>

          {favorites.length === 0 ? (
            <p className="feedback">
              Sua wiki ainda está vazia. Salve repositórios na aba de resultados.
            </p>
          ) : (
            <div className="card-grid">
              {filteredFavorites.map((repo) => (
                <article className="repo-card wiki-card" key={repo.id}>
                  <div className="repo-main">
                    <img
                      src={repo.owner.avatar_url}
                      alt={repo.owner.login}
                      loading="lazy"
                    />

                    <div>
                      <h3>{repo.full_name}</h3>
                      <p>{repo.description ?? 'Sem descrição informada.'}</p>
                    </div>
                  </div>

                  <div className="meta-editor">
                    <label>
                      Categoria
                      <input
                        value={repo.category}
                        onChange={(event) =>
                          updateCategory(repo.id, event.target.value)
                        }
                        placeholder="Ex: Ferramentas"
                      />
                    </label>

                    <label>
                      Tags (separadas por vírgula)
                      <input
                        value={repo.tags.join(', ')}
                        onChange={(event) =>
                          updateTags(repo.id, event.target.value)
                        }
                        placeholder="Ex: produtividade, open-source"
                      />
                    </label>
                  </div>

                  <ul className="stats">
                    <li>⭐ {formatNumber(repo.stargazers_count)}</li>
                    <li>💻 {repo.language ?? 'N/A'}</li>
                    <li>
                      📁 Salvo em{' '}
                      {new Date(repo.savedAt).toLocaleDateString('pt-BR')}
                    </li>
                  </ul>

                  <div className="actions">
                    <a href={repo.html_url} target="_blank" rel="noreferrer">
                      Abrir repositório
                    </a>
                    <button type="button" onClick={() => removeFavorite(repo.id)}>
                      Remover da wiki
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default App
