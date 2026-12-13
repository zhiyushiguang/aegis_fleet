extends SceneTree

# Audio lifecycle and backwards-compatible settings; no acoustical/visual claim.
var checks := 0
var failures := 0
var game: Node

func _initialize() -> void:
	call_deferred("run")

func check(label: String, condition: bool) -> void:
	checks += 1
	print(("PASS " if condition else "FAIL ") + label)
	if not condition:
		failures += 1

func run() -> void:
	change_scene_to_file("res://main.tscn")
	await process_frame
	await process_frame
	game = current_scene
	game.set_physics_process(false)
	game.save_path = "res://.audio-regression-save.json"
	game.settings_path = "res://.audio-regression-settings.json"
	game._set_application_focus(true)
	var audio: DeepEchoAudio = game.audio
	check("no music or synth player before first input", not audio.unlocked and audio.music_player == null and audio.player == null)
	var legacy := FileAccess.open(game.settings_path, FileAccess.WRITE)
	legacy.store_string(JSON.stringify({"volume": 0.4, "sound": true, "sensitivity": 0.65, "low_quality": false, "cockpit": false}))
	legacy.close()
	game._load_settings()
	check("legacy v1 settings retain master and gain music defaults", is_equal_approx(audio.volume, 0.4) and audio.enabled and audio.music_enabled and is_equal_approx(audio.music_volume, 0.65))
	var key := InputEventKey.new()
	key.physical_keycode = KEY_W
	key.pressed = true
	game._input(key)
	check("first keyboard input unlocks both audio players", audio.unlocked and is_instance_valid(audio.player) and is_instance_valid(audio.music_player))
	var score := audio.music_player.stream as AudioStreamWAV
	check("preloaded music is a real stereo 87s PCM WAV", score != null and score.format == AudioStreamWAV.FORMAT_16_BITS and score.stereo and score.mix_rate == 24000 and score.get_length() > 87 and score.get_length() < 88)
	check("music uses full-length forward loop and stream playback", score.loop_mode == AudioStreamWAV.LOOP_FORWARD and score.loop_begin == 0 and score.loop_end == int(round(score.get_length() * score.mix_rate)) and audio.music_player.playback_type == AudioServer.PLAYBACK_TYPE_STREAM)
	game._show_page("play")
	check("score plays after input while game is active", audio.music_player.playing and not audio.music_player.stream_paused)
	audio.music_player.play(score.get_length() - 0.5)
	await create_timer(0.12).timeout
	var before_loop := audio.music_player.get_playback_position()
	await create_timer(0.7).timeout
	var after_loop := audio.music_player.get_playback_position()
	print("LOOP PROBE format=", score.format, " before=", before_loop, " after=", after_loop, " length=", score.get_length(), " end=", score.loop_end)
	check("actual playback seeks near the end then crosses loop boundary", before_loop > score.get_length() - 0.6 and audio.music_player.playing and after_loop > 0 and after_loop < 1.0)
	game._on_action("pause")
	check("pause suspends score and environment together", audio.suspended and audio.music_player.stream_paused and audio.player.stream_paused)
	var paused_at := audio.music_player.get_playback_position()
	await create_timer(0.16).timeout
	check("paused score keeps its playback position", absf(audio.music_player.get_playback_position() - paused_at) < 0.035)
	game._on_action("settings")
	var music_button := false
	for child in game.hud.menu_body.get_children():
		if child is Button and child.text.begins_with("音乐："):
			music_button = true
	check("settings exposes independent music toggle", music_button and audio.suspended)
	game._on_action("toggle_music")
	game._on_action("resume")
	check("music off leaves procedural sound available", not audio.music_enabled and audio.music_player.stream_paused and not audio.player.stream_paused)
	game._on_action("toggle_music")
	game._show_page("play")
	game._on_action("music_volume:0.25")
	game._on_action("volume:0.5")
	check("music gain follows master and music volume", absf(db_to_linear(audio.music_player.volume_db) - 0.5 * 0.25 * 0.7) < 0.0001)
	audio.enabled = false
	check("master mute pauses both players immediately", audio.music_player.stream_paused and audio.player.stream_paused)
	audio.enabled = true
	audio.volume = 0
	check("zero master volume silences both players", audio.music_player.stream_paused and audio.player.stream_paused)
	audio.volume = 0.5
	audio.music_volume = 0
	check("zero music volume leaves sonar environment available", audio.music_player.stream_paused and not audio.player.stream_paused)
	audio.music_volume = 0.25
	game._new_run()
	game.set_physics_process(false)
	game._set_application_focus(false)
	check("window/document focus loss pauses mission and all audio", game.page == "pause" and audio.suspended and audio.music_player.stream_paused and audio.player.stream_paused)
	game._set_application_focus(true)
	check("focus return leaves mission paused until explicit resume", game.page == "pause" and audio.suspended)
	game._on_action("resume")
	check("explicit resume restores both players", not audio.suspended and not audio.music_player.stream_paused and not audio.player.stream_paused)
	game._on_action("settings")
	game._on_action("toggle_music")
	var settings := FileAccess.open(game.settings_path, FileAccess.READ)
	var saved: Dictionary = JSON.parse_string(settings.get_as_text())
	settings.close()
	audio.music_enabled = true
	audio.music_volume = 0.9
	game._load_settings()
	check("music switch and volume persist separately in v1 settings", not audio.music_enabled and is_equal_approx(audio.music_volume, 0.25) and saved.has("music") and saved.has("music_volume"))
	print("DEEP ECHO MUSIC LIFECYCLE: %s (%d/%d)" % ["PASS" if failures == 0 else "FAIL", checks - failures, checks])
	game.queue_free()
	await process_frame
	await create_timer(0.15).timeout
	quit(0 if failures == 0 else 1)
