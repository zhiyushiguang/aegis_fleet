class_name DeepEchoAudio
extends Node

const MUSIC: AudioStreamWAV = preload("res://assets/music/deep-echo.wav")

var player: AudioStreamPlayer
var music_player: AudioStreamPlayer
var playback: AudioStreamGeneratorPlayback
var enabled := true:
	set(value):
		enabled = value
		_sync_players()
var volume := 0.55:
	set(value):
		volume = clampf(value, 0, 1)
		_sync_players()
var music_enabled := true:
	set(value):
		music_enabled = value
		_sync_players()
var music_volume := 0.65:
	set(value):
		music_volume = clampf(value, 0, 1)
		_sync_players()
var suspended := false
var unlocked := false
var throttle := 0.0
var phase := 0.0
var phase2 := 0.0
var ping_time := 99.0
var ping_phase := 0.0
var chime_time := 99.0
var sample_rate := 22050.0
var noise_seed := 417
var low_noise := 0.0

func unlock() -> void:
	if unlocked:
		return
	unlocked = true
	player = AudioStreamPlayer.new()
	var generator := AudioStreamGenerator.new()
	generator.mix_rate = sample_rate
	generator.buffer_length = 0.12
	player.stream = generator
	# Web defaults to sample playback; procedural generators need a live stream.
	player.playback_type = AudioServer.PLAYBACK_TYPE_STREAM
	player.name = "EnvironmentAndSonar"
	player.volume_db = -5
	add_child(player)
	player.play()
	playback = player.get_stream_playback()
	music_player = AudioStreamPlayer.new()
	music_player.name = "DeepEchoScore"
	# Duplicate the imported resource so loop settings never mutate a shared asset.
	var score := MUSIC.duplicate() as AudioStreamWAV
	score.loop_mode = AudioStreamWAV.LOOP_FORWARD
	score.loop_begin = 0
	score.loop_end = int(round(score.get_length() * score.mix_rate))
	music_player.stream = score
	# Stream playback supports pause/resume and looping on Compatibility Web exports.
	music_player.playback_type = AudioServer.PLAYBACK_TYPE_STREAM
	add_child(music_player)
	music_player.play()
	_sync_players()

func set_suspended(value: bool) -> void:
	suspended = value
	_sync_players()

func _sync_players() -> void:
	if is_instance_valid(player):
		player.stream_paused = suspended or not enabled or volume <= 0
	if is_instance_valid(music_player):
		music_player.volume_db = linear_to_db(maxf(0.0001, volume * music_volume * 0.7))
		music_player.stream_paused = suspended or not enabled or not music_enabled or volume <= 0 or music_volume <= 0

func ping() -> void:
	ping_time = 0.0
	ping_phase = 0.0

func chime() -> void:
	chime_time = 0.0

func _process(_dt: float) -> void:
	if playback == null or suspended or not enabled or volume <= 0:
		return
	var count := playback.get_frames_available()
	if count <= 0:
		return
	var buffer := PackedVector2Array()
	buffer.resize(count)
	var step := 1.0 / sample_rate
	for i in range(count):
		phase = fmod(phase + (42 + throttle * 32) * TAU * step, TAU)
		phase2 = fmod(phase2 + (64 + throttle * 37) * TAU * step, TAU)
		noise_seed = (noise_seed * 1664525 + 1013904223) & 0x7fffffff
		var white := float(noise_seed) / 1073741824.0 - 1.0
		low_noise = lerpf(low_noise, white, 0.015)
		var signal_value := (sin(phase) * 0.022 + sin(phase2) * 0.013 + low_noise * 0.12) * (0.3 + throttle * 0.7)
		if ping_time < 2.3:
			var frequency := 1160.0 - ping_time * 205.0
			ping_phase += frequency * TAU * step
			var envelope := minf(1, ping_time * 70) * exp(-ping_time * 3.0)
			signal_value += sin(ping_phase) * envelope * 0.27
			# A delayed soft harmonic gives a watery return without external assets.
			if ping_time > 0.4:
				signal_value += sin(ping_phase * 0.5) * exp(-(ping_time - 0.4) * 2.7) * 0.065
		if chime_time < 1.0:
			var note := 523.25 if chime_time < 0.23 else (659.25 if chime_time < 0.46 else 783.99)
			signal_value += sin(chime_time * TAU * note) * exp(-fmod(chime_time, 0.23) * 13) * 0.12
		ping_time += step
		chime_time += step
		var value := clampf(signal_value * volume, -0.8, 0.8) if enabled else 0.0
		buffer[i] = Vector2(value, value)
	playback.push_buffer(buffer)

func _exit_tree() -> void:
	# Break the generator/playback references before the audio server shuts down.
	if is_instance_valid(player):
		player.stop()
	playback = null
	if is_instance_valid(player):
		player.stream = null
	if is_instance_valid(music_player):
		music_player.stop()
		music_player.stream = null
