import { describe, it, expect, beforeEach } from "vitest"

// Mock Clarity testing environment
const mockClarityEnv = {
  accounts: {
    deployer: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
    wallet_1: "ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5",
    wallet_2: "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG",
  },
  blockHeight: 1,
  txSender: "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
}

// Mock contract state
let contractState = {
  artworks: new Map(),
  artworkMetadata: new Map(),
  authorizedAppraisers: new Map(),
  nextArtworkId: 1,
}

// Mock contract functions
const artRegistryContract = {
  registerArtwork: (
      title,
      artist,
      creationYear,
      medium,
      dimensions,
      estimatedValue,
      ipfsHash,
      description,
      conditionRating,
  ) => {
    if (!title || title.length === 0) return { error: 103 }
    if (!artist || artist.length === 0) return { error: 103 }
    if (creationYear <= 1800) return { error: 103 }
    if (estimatedValue <= 0) return { error: 103 }
    if (conditionRating > 10) return { error: 103 }
    
    const artworkId = contractState.nextArtworkId
    
    contractState.artworks.set(artworkId, {
      title,
      artist,
      creationYear,
      medium,
      dimensions,
      estimatedValue,
      currentOwner: mockClarityEnv.txSender,
      isFractionalized: false,
      registrationBlock: mockClarityEnv.blockHeight,
      ipfsHash,
    })
    
    contractState.artworkMetadata.set(artworkId, {
      description,
      provenanceSummary: "",
      conditionRating,
      lastAppraisalDate: mockClarityEnv.blockHeight,
      certificationAuthority: "",
    })
    
    contractState.nextArtworkId += 1
    return { success: artworkId }
  },
  
  updateValuation: (artworkId, newValue, conditionRating, certificationAuthority) => {
    if (!contractState.artworks.has(artworkId)) return { error: 102 }
    if (!contractState.authorizedAppraisers.has(mockClarityEnv.txSender)) return { error: 100 }
    if (newValue <= 0) return { error: 103 }
    if (conditionRating > 10) return { error: 103 }
    
    const artwork = contractState.artworks.get(artworkId)
    artwork.estimatedValue = newValue
    contractState.artworks.set(artworkId, artwork)
    
    const metadata = contractState.artworkMetadata.get(artworkId)
    metadata.conditionRating = conditionRating
    metadata.lastAppraisalDate = mockClarityEnv.blockHeight
    metadata.certificationAuthority = certificationAuthority
    contractState.artworkMetadata.set(artworkId, metadata)
    
    return { success: true }
  },
  
  transferOwnership: (artworkId, newOwner) => {
    if (!contractState.artworks.has(artworkId)) return { error: 102 }
    
    const artwork = contractState.artworks.get(artworkId)
    if (artwork.currentOwner !== mockClarityEnv.txSender) return { error: 100 }
    if (artwork.isFractionalized) return { error: 100 }
    
    artwork.currentOwner = newOwner
    contractState.artworks.set(artworkId, artwork)
    return { success: true }
  },
  
  addAppraiser: (appraiser) => {
    if (mockClarityEnv.txSender !== mockClarityEnv.accounts.deployer) return { error: 100 }
    contractState.authorizedAppraisers.set(appraiser, true)
    return { success: true }
  },
  
  getArtwork: (artworkId) => {
    return contractState.artworks.get(artworkId) || null
  },
  
  getArtworkMetadata: (artworkId) => {
    return contractState.artworkMetadata.get(artworkId) || null
  },
  
  getNextArtworkId: () => {
    return contractState.nextArtworkId
  },
  
  isAuthorizedAppraiser: (appraiser) => {
    return contractState.authorizedAppraisers.has(appraiser)
  },
}

describe("Art Registry Contract", () => {
  beforeEach(() => {
    // Reset contract state before each test
    contractState = {
      artworks: new Map(),
      artworkMetadata: new Map(),
      authorizedAppraisers: new Map(),
      nextArtworkId: 1,
    }
    mockClarityEnv.txSender = mockClarityEnv.accounts.deployer
    mockClarityEnv.blockHeight = 1
  })
  
  describe("Artwork Registration", () => {
    it("should reject artwork with invalid input", () => {
      const result = artRegistryContract.registerArtwork(
          "", // Empty title
          "Artist",
          2000,
          "Medium",
          "Dimensions",
          1000000,
          "hash",
          "Description",
          5,
      )
      
      expect(result.error).toBe(103) // ERR-INVALID-INPUT
    })
    
    it("should reject artwork with invalid creation year", () => {
      const result = artRegistryContract.registerArtwork(
          "Title",
          "Artist",
          1700, // Too old
          "Medium",
          "Dimensions",
          1000000,
          "hash",
          "Description",
          5,
      )
      
      expect(result.error).toBe(103) // ERR-INVALID-INPUT
    })
    
    it("should reject artwork with invalid condition rating", () => {
      const result = artRegistryContract.registerArtwork(
          "Title",
          "Artist",
          2000,
          "Medium",
          "Dimensions",
          1000000,
          "hash",
          "Description",
          15, // Rating too high
      )
      
      expect(result.error).toBe(103) // ERR-INVALID-INPUT
    })
  })
  
  describe("Valuation Updates", () => {
    beforeEach(() => {
      // Register an artwork first
      artRegistryContract.registerArtwork(
          "Test Artwork",
          "Test Artist",
          2000,
          "Oil",
          "50x50cm",
          1000000,
          "hash",
          "Description",
          8,
      )
      
      // Add an authorized appraiser
      artRegistryContract.addAppraiser(mockClarityEnv.accounts.wallet_1)
    })
    
    it("should allow authorized appraiser to update valuation", () => {
      mockClarityEnv.txSender = mockClarityEnv.accounts.wallet_1
      
      const result = artRegistryContract.updateValuation(1, 2000000, 7, "Sothebys")
      expect(result.success).toBe(true)
      
      const artwork = artRegistryContract.getArtwork(1)
      expect(artwork.estimatedValue).toBe(2000000)
      
      const metadata = artRegistryContract.getArtworkMetadata(1)
      expect(metadata.conditionRating).toBe(7)
      expect(metadata.certificationAuthority).toBe("Sothebys")
    })
    
    it("should reject valuation update from unauthorized user", () => {
      mockClarityEnv.txSender = mockClarityEnv.accounts.wallet_2
      
      const result = artRegistryContract.updateValuation(1, 2000000, 7, "Sothebys")
      expect(result.error).toBe(100) // ERR-NOT-AUTHORIZED
    })
    
    it("should reject valuation update for non-existent artwork", () => {
      mockClarityEnv.txSender = mockClarityEnv.accounts.wallet_1
      
      const result = artRegistryContract.updateValuation(999, 2000000, 7, "Sothebys")
      expect(result.error).toBe(102) // ERR-ARTWORK-NOT-FOUND
    })
  })
  
  describe("Ownership Transfer", () => {
    beforeEach(() => {
      artRegistryContract.registerArtwork(
          "Test Artwork",
          "Test Artist",
          2000,
          "Oil",
          "50x50cm",
          1000000,
          "hash",
          "Description",
          8,
      )
    })
    
    it("should allow owner to transfer artwork", () => {
      const result = artRegistryContract.transferOwnership(1, mockClarityEnv.accounts.wallet_1)
      expect(result.success).toBe(true)
      
      const artwork = artRegistryContract.getArtwork(1)
      expect(artwork.currentOwner).toBe(mockClarityEnv.accounts.wallet_1)
    })
    
    it("should reject transfer from non-owner", () => {
      mockClarityEnv.txSender = mockClarityEnv.accounts.wallet_1
      
      const result = artRegistryContract.transferOwnership(1, mockClarityEnv.accounts.wallet_2)
      expect(result.error).toBe(100) // ERR-NOT-AUTHORIZED
    })
  })
  
  describe("Read-only Functions", () => {
    beforeEach(() => {
      artRegistryContract.registerArtwork(
          "Test Artwork",
          "Test Artist",
          2000,
          "Oil",
          "50x50cm",
          1000000,
          "hash",
          "Description",
          8,
      )
    })
    
    it("should return correct next artwork ID", () => {
      expect(artRegistryContract.getNextArtworkId()).toBe(2)
    })
    
    it("should check appraiser authorization correctly", () => {
      expect(artRegistryContract.isAuthorizedAppraiser(mockClarityEnv.accounts.wallet_1)).toBe(false)
      
      artRegistryContract.addAppraiser(mockClarityEnv.accounts.wallet_1)
      expect(artRegistryContract.isAuthorizedAppraiser(mockClarityEnv.accounts.wallet_1)).toBe(true)
    })
    
    it("should return null for non-existent artwork", () => {
      expect(artRegistryContract.getArtwork(999)).toBe(null)
      expect(artRegistryContract.getArtworkMetadata(999)).toBe(null)
    })
  })
})
