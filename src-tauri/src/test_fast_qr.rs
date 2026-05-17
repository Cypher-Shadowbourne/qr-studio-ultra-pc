use fast_qr::qr::QRBuilder;
use fast_qr::ECL;
use fast_qr::Version;
use fast_qr::Mask;

fn main() {
    let _ = QRBuilder::new("test".to_string())
        .version(Version::V1)
        .mask(Mask::M0)
        .build();
}
