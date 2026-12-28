use serde::Serialize;

use crate::ai::AiPlaylist;
use crate::integrations::IntegrationsPublicState;
use crate::navidrome::{NavidromeHomeData, NavidromeSearchData};
use crate::updater::{self, UpdateInfo};
use crate::ytmusic::{
    AccountProfile, ArtistPageData, ArtistSection, CachedSnapshot, HomeSection, LyricsData,
    MoodGenreSection, PlaylistItem, TrackItem,
};

#[derive(Debug, Clone, Serialize)]
pub struct AppState {
    pub name: String,
    pub handle: String,
    pub avatar_url: String,
    pub has_cookies: bool,
    pub cookies_dir: String,
    pub playlists: Vec<PlaylistItem>,
    pub ai_playlists: Vec<AiPlaylist>,
    pub active_ai_playlist: Option<AiPlaylist>,
    pub is_generating_ai: bool,
    pub ai_error: Option<String>,
    pub active_playlist_id: Option<String>,
    pub active_playlist_title: String,
    pub playlist_tracks: Vec<TrackItem>,
    pub is_loading_playlist: bool,
    pub playlist_error: Option<String>,
    pub tracks: Vec<TrackItem>,
    pub home_mixes: Vec<PlaylistItem>,
    pub home_sections: Vec<HomeSection>,
    pub is_loading_tracks: bool,
    pub tracks_error: Option<String>,
    pub new_releases: Vec<TrackItem>,
    pub release_sections: Vec<HomeSection>,
    pub is_loading_releases: bool,
    pub releases_error: Option<String>,
    pub search_query: String,
    pub search_results: Vec<TrackItem>,
    pub is_searching: bool,
    pub search_error: Option<String>,
    pub mood_genres: Vec<MoodGenreSection>,
    pub is_loading_mood_genres: bool,
    pub mood_genres_error: Option<String>,
    pub active_category_title: String,
    pub active_category_params: Option<String>,
    pub category_playlists: Vec<PlaylistItem>,
    pub is_loading_category: bool,
    pub category_error: Option<String>,
    pub podcasts: Vec<TrackItem>,
    pub is_loading_podcasts: bool,
    pub podcasts_error: Option<String>,
    pub lyrics_track_id: Option<String>,
    pub lyrics: Option<LyricsData>,
    pub is_loading_lyrics: bool,
    pub lyrics_error: Option<String>,
    pub artist_sections: Vec<ArtistSection>,
    pub is_loading_artists: bool,
    pub artists_error: Option<String>,
    pub active_artist_name: String,
    pub artist_page: Option<ArtistPageData>,
    pub is_loading_artist: bool,
    pub artist_error: Option<String>,
    pub app_version: String,
    pub update_info: Option<UpdateInfo>,
    pub is_checking_update: bool,
    pub is_installing_update: bool,
    pub update_error: Option<String>,
    pub update_notice: Option<String>,
    pub integrations: IntegrationsPublicState,
    pub navidrome_test_status: Option<String>,
    pub navidrome_test_error: Option<String>,
    pub is_testing_navidrome: bool,
    pub navidrome_home: NavidromeHomeData,
    pub is_loading_navidrome: bool,
    pub navidrome_error: Option<String>,
    pub navidrome_collection_title: String,
    pub navidrome_collection_tracks: Vec<TrackItem>,
    pub is_loading_navidrome_collection: bool,
    pub navidrome_search_query: String,
    pub navidrome_search_results: NavidromeSearchData,
    pub is_searching_navidrome: bool,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            name: String::from("Guest"),
            handle: String::from("Sign in"),
            avatar_url: String::new(),
            has_cookies: false,
            cookies_dir: String::new(),
            playlists: Vec::new(),
            ai_playlists: Vec::new(),
            active_ai_playlist: None,
            is_generating_ai: false,
            ai_error: None,
            active_playlist_id: None,
            active_playlist_title: String::new(),
            playlist_tracks: Vec::new(),
            is_loading_playlist: false,
            playlist_error: None,
            tracks: Vec::new(),
            home_mixes: Vec::new(),
            home_sections: Vec::new(),
            is_loading_tracks: false,
            tracks_error: None,
            new_releases: Vec::new(),
            release_sections: Vec::new(),
            is_loading_releases: false,
            releases_error: None,
            search_query: String::new(),
            search_results: Vec::new(),
            is_searching: false,
            search_error: None,
            mood_genres: Vec::new(),
            is_loading_mood_genres: false,
            mood_genres_error: None,
            active_category_title: String::new(),
            active_category_params: None,
            category_playlists: Vec::new(),
            is_loading_category: false,
            category_error: None,
            podcasts: Vec::new(),
            is_loading_podcasts: false,
            podcasts_error: None,
            lyrics_track_id: None,
            lyrics: None,
            is_loading_lyrics: false,
            lyrics_error: None,
            artist_sections: Vec::new(),
            is_loading_artists: false,
            artists_error: None,
            active_artist_name: String::new(),
            artist_page: None,
            is_loading_artist: false,
            artist_error: None,
            app_version: updater::current_version().to_string(),
            update_info: None,
            is_checking_update: false,
            is_installing_update: false,
            update_error: None,
            update_notice: None,
            integrations: IntegrationsPublicState::default(),
            navidrome_test_status: None,
            navidrome_test_error: None,
            is_testing_navidrome: false,
            navidrome_home: NavidromeHomeData::default(),
            is_loading_navidrome: false,
            navidrome_error: None,
            navidrome_collection_title: String::new(),
            navidrome_collection_tracks: Vec::new(),
            is_loading_navidrome_collection: false,
            navidrome_search_query: String::new(),
            navidrome_search_results: NavidromeSearchData::default(),
            is_searching_navidrome: false,
        }
    }
}

impl AppState {
    pub fn sync_cookies_status(&mut self, has_cookies: bool, cookies_dir: String) {
        self.has_cookies = has_cookies;
        self.cookies_dir = cookies_dir;
        if !has_cookies {
            self.name = String::from("Guest");
            self.handle = String::from("Sign in");
            self.avatar_url.clear();
            self.playlists.clear();
            self.active_playlist_id = None;
            self.playlist_tracks.clear();
        } else if self.name == "Guest" {
            self.name = String::from("YouTube Account");
            self.handle = String::from("Signed in");
        }
    }

    pub fn set_account_data(&mut self, profile: AccountProfile, playlists: Vec<PlaylistItem>) {
        self.name = profile.name;
        self.handle = profile.handle;
        self.avatar_url = profile.avatar_url;
        self.playlists = playlists;
    }

    pub fn set_playlist_loading(&mut self, id: String, title: String) {
        self.active_playlist_id = Some(id);
        self.active_playlist_title = title;
        self.playlist_tracks.clear();
        self.is_loading_playlist = true;
        self.playlist_error = None;
    }

    pub fn set_playlist_loaded(&mut self, tracks: Vec<TrackItem>) {
        self.playlist_tracks = tracks;
        self.is_loading_playlist = false;
        self.playlist_error = None;
    }

    pub fn set_playlist_error(&mut self, err: String) {
        self.is_loading_playlist = false;
        self.playlist_error = Some(err);
    }

    pub fn set_tracks_loading(&mut self) {
        self.is_loading_tracks = true;
        self.tracks_error = None;
    }

    pub fn set_tracks_loaded(
        &mut self,
        tracks: Vec<TrackItem>,
        mixes: Vec<PlaylistItem>,
        sections: Vec<HomeSection>,
    ) {
        self.tracks = tracks;
        self.home_mixes = mixes;
        self.home_sections = sections;
        self.is_loading_tracks = false;
        self.tracks_error = None;
    }

    pub fn set_tracks_error(&mut self, err: String) {
        self.is_loading_tracks = false;
        self.tracks_error = Some(err);
    }

    pub fn set_releases_loading(&mut self) {
        self.is_loading_releases = true;
        self.releases_error = None;
    }

    pub fn set_releases_loaded(&mut self, releases: Vec<TrackItem>, sections: Vec<HomeSection>) {
        self.new_releases = releases;
        self.release_sections = sections;
        self.is_loading_releases = false;
        self.releases_error = None;
    }

    pub fn set_releases_error(&mut self, err: String) {
        self.is_loading_releases = false;
        self.releases_error = Some(err);
    }

    pub fn clear_search(&mut self) {
        self.search_query.clear();
        self.search_results.clear();
        self.is_searching = false;
        self.search_error = None;
    }

    pub fn set_search_loading(&mut self, query: String) {
        self.search_query = query;
        self.is_searching = true;
        self.search_error = None;
    }

    pub fn set_search_loaded(&mut self, results: Vec<TrackItem>) {
        self.search_results = results;
        self.is_searching = false;
        self.search_error = None;
    }

    pub fn set_search_error(&mut self, err: String) {
        self.is_searching = false;
        self.search_error = Some(err);
    }

    pub fn set_mood_genres_loading(&mut self) {
        self.is_loading_mood_genres = true;
        self.mood_genres_error = None;
    }

    pub fn set_mood_genres_loaded(&mut self, sections: Vec<MoodGenreSection>) {
        self.mood_genres = sections;
        self.is_loading_mood_genres = false;
        self.mood_genres_error = None;
    }

    pub fn set_mood_genres_error(&mut self, err: String) {
        self.is_loading_mood_genres = false;
        self.mood_genres_error = Some(err);
    }

    pub fn set_category_loading(&mut self, params: String, title: String) {
        self.active_category_params = Some(params);
        self.active_category_title = title;
        self.category_playlists.clear();
        self.is_loading_category = true;
        self.category_error = None;
    }

    pub fn set_category_loaded(&mut self, playlists: Vec<PlaylistItem>) {
        self.category_playlists = playlists;
        self.is_loading_category = false;
        self.category_error = None;
    }

    pub fn set_category_error(&mut self, err: String) {
        self.is_loading_category = false;
        self.category_error = Some(err);
    }

    pub fn clear_category(&mut self) {
        self.active_category_params = None;
        self.active_category_title.clear();
        self.category_playlists.clear();
        self.is_loading_category = false;
        self.category_error = None;
    }

    pub fn set_podcasts_loading(&mut self) {
        self.is_loading_podcasts = true;
        self.podcasts_error = None;
    }

    pub fn set_podcasts_loaded(&mut self, episodes: Vec<TrackItem>) {
        self.podcasts = episodes;
        self.is_loading_podcasts = false;
        self.podcasts_error = None;
    }

    pub fn set_podcasts_error(&mut self, err: String) {
        self.is_loading_podcasts = false;
        self.podcasts_error = Some(err);
    }

    pub fn set_lyrics_loading(&mut self, track_id: String) {
        self.lyrics_track_id = Some(track_id);
        self.lyrics = None;
        self.is_loading_lyrics = true;
        self.lyrics_error = None;
    }

    pub fn set_lyrics_loaded(&mut self, data: LyricsData) {
        if self.lyrics_track_id.as_deref() == Some(data.track_id.as_str()) {
            self.lyrics = Some(data);
            self.is_loading_lyrics = false;
            self.lyrics_error = None;
        }
    }

    pub fn set_lyrics_error(&mut self, track_id: &str, err: String) {
        if self.lyrics_track_id.as_deref() == Some(track_id) {
            self.is_loading_lyrics = false;
            self.lyrics_error = Some(err);
        }
    }

    pub fn set_artists_loading(&mut self) {
        self.is_loading_artists = true;
        self.artists_error = None;
    }

    pub fn set_artists_loaded(&mut self, sections: Vec<ArtistSection>) {
        self.artist_sections = sections;
        self.is_loading_artists = false;
        self.artists_error = None;
    }

    pub fn set_artists_error(&mut self, err: String) {
        self.is_loading_artists = false;
        self.artists_error = Some(err);
    }

    pub fn set_artist_loading(&mut self, name: String) {
        self.active_artist_name = name;
        self.artist_page = None;
        self.is_loading_artist = true;
        self.artist_error = None;
    }

    pub fn set_artist_loaded(&mut self, page: ArtistPageData) {
        self.active_artist_name = page.name.clone();
        self.artist_page = Some(page);
        self.is_loading_artist = false;
        self.artist_error = None;
    }

    pub fn set_artist_error(&mut self, err: String) {
        self.is_loading_artist = false;
        self.artist_error = Some(err);
    }

    pub fn set_update_checking(&mut self) {
        self.is_checking_update = true;
        self.update_error = None;
        self.update_notice = None;
    }

    pub fn set_update_checked(&mut self, info: UpdateInfo) {
        self.update_info = Some(info);
        self.is_checking_update = false;
        self.update_error = None;
    }

    pub fn set_update_error(&mut self, err: String) {
        self.is_checking_update = false;
        self.is_installing_update = false;
        self.update_error = Some(err);
    }

    pub fn set_update_installing(&mut self) {
        self.is_installing_update = true;
        self.update_error = None;
        self.update_notice = None;
    }

    pub fn set_update_notice(&mut self, msg: String) {
        self.is_installing_update = false;
        self.update_notice = Some(msg);
    }

    pub fn set_integrations(&mut self, state: IntegrationsPublicState) {
        self.integrations = state;
    }

    pub fn set_navidrome_testing(&mut self) {
        self.is_testing_navidrome = true;
        self.navidrome_test_status = None;
        self.navidrome_test_error = None;
    }

    pub fn set_navidrome_test_result(&mut self, res: Result<String, String>) {
        self.is_testing_navidrome = false;
        match res {
            Ok(msg) => {
                self.navidrome_test_status = Some(msg);
                self.navidrome_test_error = None;
            }
            Err(err) => {
                self.navidrome_test_status = None;
                self.navidrome_test_error = Some(err);
            }
        }
    }

    pub fn set_navidrome_home_loading(&mut self) {
        self.is_loading_navidrome = true;
        self.navidrome_error = None;
    }

    pub fn set_navidrome_home_loaded(&mut self, data: NavidromeHomeData) {
        self.navidrome_home = data;
        self.is_loading_navidrome = false;
        self.navidrome_error = None;
    }

    pub fn set_navidrome_home_error(&mut self, err: String) {
        self.is_loading_navidrome = false;
        self.navidrome_error = Some(err);
    }

    pub fn set_navidrome_collection_loading(&mut self, title: String) {
        self.navidrome_collection_title = title;
        self.navidrome_collection_tracks.clear();
        self.is_loading_navidrome_collection = true;
    }

    pub fn set_navidrome_collection_loaded(&mut self, tracks: Vec<TrackItem>) {
        self.navidrome_collection_tracks = tracks;
        self.is_loading_navidrome_collection = false;
    }

    pub fn set_navidrome_search_loading(&mut self, query: String) {
        self.navidrome_search_query = query;
        self.is_searching_navidrome = true;
    }

    pub fn set_navidrome_search_loaded(&mut self, res: NavidromeSearchData) {
        self.navidrome_search_results = res;
        self.is_searching_navidrome = false;
    }

    pub fn clear_navidrome_data(&mut self) {
        self.navidrome_home = NavidromeHomeData::default();
        self.navidrome_collection_title.clear();
        self.navidrome_collection_tracks.clear();
        self.navidrome_search_query.clear();
        self.navidrome_search_results = NavidromeSearchData::default();
        self.navidrome_test_status = None;
        self.navidrome_test_error = None;
        self.navidrome_error = None;
    }

    pub fn restore_cache(&mut self, cache: CachedSnapshot) {
        if let Some(profile) = cache.profile
            && self.has_cookies
        {
            self.name = profile.name;
            self.handle = profile.handle;
            self.avatar_url = profile.avatar_url;
        }
        if self.has_cookies {
            self.playlists = cache.playlists;
        }
        self.tracks = cache.tracks;
        self.home_mixes = cache.home_mixes;
        self.home_sections = cache.home_sections;
        self.new_releases = cache.new_releases;
        self.release_sections = cache.release_sections;
        self.mood_genres = cache.mood_genres;
    }

    pub fn to_cache_snapshot(&self) -> CachedSnapshot {
        let profile = if self.has_cookies {
            Some(AccountProfile {
                name: self.name.clone(),
                handle: self.handle.clone(),
                avatar_url: self.avatar_url.clone(),
            })
        } else {
            None
        };
        CachedSnapshot {
            profile,
            playlists: self.playlists.clone(),
            tracks: self.tracks.clone(),
            home_mixes: self.home_mixes.clone(),
            home_sections: self.home_sections.clone(),
            new_releases: self.new_releases.clone(),
            release_sections: self.release_sections.clone(),
            mood_genres: self.mood_genres.clone(),
        }
    }

    pub fn set_ai_generating(&mut self) {
        self.is_generating_ai = true;
        self.ai_error = None;
    }

    pub fn add_ai_playlist(&mut self, playlist: AiPlaylist) {
        self.is_generating_ai = false;
        self.ai_error = None;
        self.active_ai_playlist = Some(playlist.clone());
        self.ai_playlists.insert(0, playlist);
    }

    pub fn set_ai_error(&mut self, err: String) {
        self.is_generating_ai = false;
        self.ai_error = Some(err);
    }

    pub fn open_ai_playlist(&mut self, id: &str) {
        self.active_ai_playlist = self.ai_playlists.iter().find(|p| p.id == id).cloned();
        self.ai_error = None;
    }

    pub fn delete_ai_playlist(&mut self, id: &str) {
        self.ai_playlists.retain(|p| p.id != id);
        if self
            .active_ai_playlist
            .as_ref()
            .is_some_and(|p| p.id == id)
        {
            self.active_ai_playlist = self.ai_playlists.first().cloned();
        }
    }

    pub fn snapshot(&self) -> Self {
        self.clone()
    }
}
