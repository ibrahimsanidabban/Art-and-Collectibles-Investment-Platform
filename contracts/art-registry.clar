;; Art Registry Contract
;; Manages core artwork registration, metadata, and basic ownership

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-ARTWORK-EXISTS (err u101))
(define-constant ERR-ARTWORK-NOT-FOUND (err u102))
(define-constant ERR-INVALID-INPUT (err u103))

;; Data Variables
(define-data-var next-artwork-id uint u1)

;; Data Maps
(define-map artworks
  { artwork-id: uint }
  {
    title: (string-ascii 100),
    artist: (string-ascii 50),
    creation-year: uint,
    medium: (string-ascii 50),
    dimensions: (string-ascii 30),
    estimated-value: uint,
    current-owner: principal,
    is-fractionalized: bool,
    registration-block: uint,
    ipfs-hash: (string-ascii 64)
  }
)

(define-map artwork-metadata
  { artwork-id: uint }
  {
    description: (string-ascii 500),
    provenance-summary: (string-ascii 300),
    condition-rating: uint,
    last-appraisal-date: uint,
    certification-authority: (string-ascii 50)
  }
)

(define-map authorized-appraisers principal bool)

;; Public Functions

;; Register a new artwork
(define-public (register-artwork
    (title (string-ascii 100))
    (artist (string-ascii 50))
    (creation-year uint)
    (medium (string-ascii 50))
    (dimensions (string-ascii 30))
    (estimated-value uint)
    (ipfs-hash (string-ascii 64))
    (description (string-ascii 500))
    (condition-rating uint))
  (let ((artwork-id (var-get next-artwork-id)))
    (asserts! (> (len title) u0) ERR-INVALID-INPUT)
    (asserts! (> (len artist) u0) ERR-INVALID-INPUT)
    (asserts! (> creation-year u1800) ERR-INVALID-INPUT)
    (asserts! (> estimated-value u0) ERR-INVALID-INPUT)
    (asserts! (<= condition-rating u10) ERR-INVALID-INPUT)

    (map-set artworks
      { artwork-id: artwork-id }
      {
        title: title,
        artist: artist,
        creation-year: creation-year,
        medium: medium,
        dimensions: dimensions,
        estimated-value: estimated-value,
        current-owner: tx-sender,
        is-fractionalized: false,
        registration-block: block-height,
        ipfs-hash: ipfs-hash
      }
    )

    (map-set artwork-metadata
      { artwork-id: artwork-id }
      {
        description: description,
        provenance-summary: "",
        condition-rating: condition-rating,
        last-appraisal-date: block-height,
        certification-authority: ""
      }
    )

    (var-set next-artwork-id (+ artwork-id u1))
    (ok artwork-id)
  )
)

;; Update artwork valuation (authorized appraisers only)
(define-public (update-valuation
    (artwork-id uint)
    (new-value uint)
    (condition-rating uint)
    (certification-authority (string-ascii 50)))
  (let ((artwork (unwrap! (map-get? artworks { artwork-id: artwork-id }) ERR-ARTWORK-NOT-FOUND)))
    (asserts! (default-to false (map-get? authorized-appraisers tx-sender)) ERR-NOT-AUTHORIZED)
    (asserts! (> new-value u0) ERR-INVALID-INPUT)
    (asserts! (<= condition-rating u10) ERR-INVALID-INPUT)

    (map-set artworks
      { artwork-id: artwork-id }
      (merge artwork { estimated-value: new-value })
    )

    (map-set artwork-metadata
      { artwork-id: artwork-id }
      (merge (unwrap-panic (map-get? artwork-metadata { artwork-id: artwork-id }))
        {
          condition-rating: condition-rating,
          last-appraisal-date: block-height,
          certification-authority: certification-authority
        }
      )
    )

    (ok true)
  )
)

;; Transfer artwork ownership
(define-public (transfer-ownership (artwork-id uint) (new-owner principal))
  (let ((artwork (unwrap! (map-get? artworks { artwork-id: artwork-id }) ERR-ARTWORK-NOT-FOUND)))
    (asserts! (is-eq tx-sender (get current-owner artwork)) ERR-NOT-AUTHORIZED)
    (asserts! (not (get is-fractionalized artwork)) ERR-NOT-AUTHORIZED)

    (map-set artworks
      { artwork-id: artwork-id }
      (merge artwork { current-owner: new-owner })
    )

    (ok true)
  )
)

;; Mark artwork as fractionalized (called by fractional ownership contract)
(define-public (set-fractionalized (artwork-id uint) (fractionalized bool))
  (let ((artwork (unwrap! (map-get? artworks { artwork-id: artwork-id }) ERR-ARTWORK-NOT-FOUND)))
    ;; Only allow authorized contracts to call this
    (asserts! (is-eq contract-caller CONTRACT-OWNER) ERR-NOT-AUTHORIZED)

    (map-set artworks
      { artwork-id: artwork-id }
      (merge artwork { is-fractionalized: fractionalized })
    )

    (ok true)
  )
)

;; Admin Functions

;; Add authorized appraiser
(define-public (add-appraiser (appraiser principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (map-set authorized-appraisers appraiser true)
    (ok true)
  )
)

;; Remove authorized appraiser
(define-public (remove-appraiser (appraiser principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    (map-delete authorized-appraisers appraiser)
    (ok true)
  )
)

;; Read-only Functions

;; Get artwork details
(define-read-only (get-artwork (artwork-id uint))
  (map-get? artworks { artwork-id: artwork-id })
)

;; Get artwork metadata
(define-read-only (get-artwork-metadata (artwork-id uint))
  (map-get? artwork-metadata { artwork-id: artwork-id })
)

;; Get next artwork ID
(define-read-only (get-next-artwork-id)
  (var-get next-artwork-id)
)

;; Check if appraiser is authorized
(define-read-only (is-authorized-appraiser (appraiser principal))
  (default-to false (map-get? authorized-appraisers appraiser))
)

;; Get artwork owner
(define-read-only (get-artwork-owner (artwork-id uint))
  (match (map-get? artworks { artwork-id: artwork-id })
    artwork (some (get current-owner artwork))
    none
  )
)
