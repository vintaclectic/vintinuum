<?php
// Run through apply.sh or undo.sh using WP-CLI.
if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit( 1 );
}

if ( count( $args ) !== 1 || ! in_array( $args[0], array( 'apply', 'undo' ), true ) ) {
	WP_CLI::error( 'Use apply.sh or undo.sh.' );
}

$details = json_decode( file_get_contents( __DIR__ . '/expected.json' ), true, 512, JSON_THROW_ON_ERROR );
$hours   = array();
foreach ( explode( "\n", $details['hours'] ) as $line ) {
	list( $day, $time ) = explode( ': ', $line, 2 );
	$hours[ $day ]     = $time;
}
$details['hours'] = $hours;

$map_url = getenv( 'STUDIO_MAP_URL' );
if ( false !== $map_url ) {
	if ( ! preg_match( '~\Ahttps?://[^\s/"\\\\]+(?:/[^\s"\\\\]*)?/contact/\#find-us\z~D', $map_url ) ) {
		WP_CLI::error( 'STUDIO_MAP_URL must be the complete migrated Contact URL ending in /contact/#find-us.' );
	}
	$details['map_url'] = $map_url;
}

$fixed   = serialize( $details );
$pointer = 's:7:"map_url";';
$needle  = $pointer . serialize( $details['map_url'] );
$stale   = $pointer . 's:58:"' . $details['map_url'] . '";';
$broken  = str_replace( $needle, $stale, $fixed, $replaced );
if ( 1 !== $replaced || $fixed === $broken ) {
	WP_CLI::error( 'The supplied map URL does not produce the expected damaged value.' );
}

list( $expected, $target ) = 'apply' === $args[0]
	? array( $broken, $fixed )
	: array( $fixed, $broken );

global $wpdb;
$name = 'mf_studio_details';
$read = $wpdb->prepare(
	"SELECT option_value FROM {$wpdb->options} WHERE option_name = %s",
	$name
);
$current = $wpdb->get_var( $read );

if ( $current === $expected ) {
	// Compare the raw bytes again as part of the write to protect concurrent edits.
	$updated = $wpdb->query(
		$wpdb->prepare(
			"UPDATE {$wpdb->options} SET option_value = %s
			WHERE option_name = %s AND BINARY option_value = BINARY %s",
			$target,
			$name,
			$expected
		)
	);
	if ( 1 !== $updated ) {
		WP_CLI::error( 'Studio details changed during the operation or the database write failed.' );
	}
	$message = 'Studio details option updated.';
} elseif ( $current === $target ) {
	$message = 'Studio details already match the requested state.';
} else {
	WP_CLI::error( 'Studio details option is missing or differs from the expected bytes. Confirm the migrated URL and leave any later Studio details edits in place.' );
}

// Keep WordPress's option caches consistent without clearing unrelated fragments.
wp_cache_delete( $name, 'options' );
wp_cache_delete( 'alloptions', 'options' );
WP_CLI::success( $message );
